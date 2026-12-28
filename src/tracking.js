import { Association, MAX_FACES, createSampler, describe } from './association.js'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

// MediaPipe supplies each triangle as three consecutive directed edges.
// Keep the winding for fills, but draw shared wireframe edges only once.
function meshTopology() {
  const edges = [], triangles = [], seen = new Set()
  const mesh = FaceLandmarker.FACE_LANDMARKS_TESSELATION
  for (let i = 0; i < mesh.length; i++) {
    const { start: a, end: b } = mesh[i]
    if (i % 3 === 0) triangles.push([a, b, mesh[i + 1].end])
    const key = Math.min(a, b) * 478 + Math.max(a, b)
    if (seen.has(key)) continue
    seen.add(key)
    edges.push([a, b])
  }

  // Closed paths, with no duplicate endpoint. Sides here refer to the
  // unmirrored image. Indices are stable even when the preview flips.
  return {
    edges, triangles,
    oval: FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map(e => e.start),
    lips: [61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185],
    innerLips: [78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191],
    leftEye: [33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246],
    rightEye: [263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466],
    leftBrow: [46,53,52,65,55,107,66,105,63,70],
    rightBrow: [276,283,282,295,285,336,296,334,293,300],
    leftIris: [469,470,471,472],
    rightIris: [474,475,476,477],
  }
}

export const topology = meshTopology()

const mid = (a, b) => ({ x: (a.x+b.x)/2, y: (a.y+b.y)/2, z: (a.z+b.z)/2 })
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)

/** Convert normalized source landmarks to preview pixels. z uses the width
 * scale, with negative values closer to the viewer. Angles are in radians. */
export function makeFace(landmarks, width, height, mirrored = false, expressions = {}) {
  if (!landmarks || landmarks.length < 468) return null
  const p = landmarks.map(({ x, y, z = 0 }) => ({
    x: (mirrored ? 1 - x : x) * width, y: y * height, z: z * width,
  }))
  // Use eye corners instead of irises so glasses stay put during a glance.
  const a = mid(p[33], p[133]), b = mid(p[362], p[263])
  const leftEye = mirrored ? b : a, rightEye = mirrored ? a : b
  const left = p[mirrored ? 454 : 234], right = p[mirrored ? 234 : 454]
  const forehead = p[10], chin = p[152]
  const faceWidth = distance(left, right), faceHeight = distance(forehead, chin)
  return {
    points: p, mirrored, expressions,
    center: mid(forehead, chin), forehead, chin,
    nose: p[1], mouth: mid(p[13], p[14]),
    leftEye, rightEye, eyes: mid(a, b), eyeDistance: distance(a, b),
    width: faceWidth, height: faceHeight,
    angle: Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x),
    yaw: Math.atan2(right.z - left.z, faceWidth),
    pitch: Math.atan2(chin.z - forehead.z, faceHeight),
    mouthOpen: expressions.jawOpen ?? 0,
    smile: ((expressions.mouthSmileLeft ?? 0) + (expressions.mouthSmileRight ?? 0)) / 2,
    // Blendshape names use anatomical sides, convenience fields screen sides.
    blinkLeft: (mirrored ? expressions.eyeBlinkLeft : expressions.eyeBlinkRight) ?? 0,
    blinkRight: (mirrored ? expressions.eyeBlinkRight : expressions.eyeBlinkLeft) ?? 0,
  }
}

export async function createTracker() {
  // Explicit fileset keeps MediaPipe offline, including the WASM bootstrap.
  const files = await FilesetResolver.forVisionTasks(new URL('./wasm', document.baseURI).href)
  const open = delegate => FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: new URL('./models/face_landmarker.task', document.baseURI).href, delegate },
    runningMode: 'VIDEO',
    numFaces: MAX_FACES,
    outputFaceBlendshapes: true,
  })

  let detector, delegate = 'GPU', previousTime = -1
  try {
    detector = await open(delegate)
  } catch (error) {
    console.warn('MediaPipe GPU unavailable. Switching to CPU.', error)
    delegate = 'CPU'
    detector = await open(delegate)
  }

  const identities = new Association()
  const sample = createSampler()
  let previous = new Map()
  function reset() {
    identities.reset()
    previous.clear()
  }

  return {
    delegate,
    reset,
    get tracks() { return identities.tracks },
    detect(videoOrImage, timestampMs, width, height, mirrored = false, crop = {}) {
      if (!detector) return []
      // A replacement camera can restart its media clock at zero.
      const now = Math.max(previousTime + 1, timestampMs)
      previousTime = now
      const result = detector.detectForVideo(videoOrImage, now)
      const pixels = result.faceLandmarks.length ? sample(videoOrImage) : null
      const aspect = width/height
      const observations = result.faceLandmarks.map((landmarks,i) => ({
        landmarks, i, ...describe(landmarks,pixels,aspect,crop)
      })).filter(item => item.size > 0 && Number.isFinite(item.x) && Number.isFinite(item.y))
      // Initial assignment is intuitive left-to-right, then stays tied to
      // trajectories in the unmirrored source regardless of detection order.
      observations.sort((a,b) => mirrored ? b.x-a.x : a.x-b.x)
      const ids = identities.update(observations,now)
      const next = new Map()
      const faces = observations.map(({landmarks,i},j) => {
        const id = ids[j]
        const expressions = {}
        for (const category of result.faceBlendshapes[i]?.categories ?? []) {
          expressions[category.categoryName] = category.score
        }
        const last = previous.get(id)
        if (last && now-last.time < 120 && last.scaleX === crop.scaleX &&
            last.scaleY === crop.scaleY && last.aspect === aspect) {
          stabilize(landmarks, last.points, aspect, now-last.time)
        }
        next.set(id, {points:landmarks,time:now,aspect,scaleX:crop.scaleX,scaleY:crop.scaleY})
        const face = makeFace(landmarks,width,height,mirrored,expressions)
        face.id = id
        return face
      })
      previous = next
      return faces.sort((a,b) => a.id-b.id)
    },
    close() {
      reset()
      detector?.close()
      detector = null
    },
  }
}

// MediaPipe does not smooth landmarks when tracking multiple faces. Apply a
// per-ID adaptive low-pass filter to quiet jitter while keeping fast gestures.
function stabilize(current, previous, aspect, elapsed) {
  const scale = .05 * Math.hypot((current[10].x-current[152].x)*aspect,current[10].y-current[152].y)
  const decay = Math.exp(-elapsed / 48)
  for (let i=0; i<current.length; i++) {
    const p = current[i], q = previous[i]
    const motion = Math.hypot((p.x-q.x)*aspect, p.y-q.y)
    const weight = decay * Math.max(0,1-motion/scale)
    p.x += (q.x-p.x)*weight
    p.y += (q.y-p.y)*weight
    p.z += (q.z-p.z)*weight
  }
}
