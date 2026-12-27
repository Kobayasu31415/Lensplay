// Tracking IDs only exist during the current camera session. The tracker stores
// motion and a few low-resolution color averages, not a gallery of people.
export const MAX_FACES = 4
export const LOST_MS = 3000
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

// Patches are in units of head width/height about the center, with roll removed.
// A shirt can be off-screen or hidden behind another person. It is useful on
// re-entry, but its absence should not prevent matching.
const patches = [
  [0, -.59, .19, .08, 1.4], [-.32,-.41,.09,.10,.8], [.32,-.41,.09,.10,.8],
  [-.50,.05,.07,.17,.6], [.50,.05,.07,.17,.6], [0,-.28,.16,.07,.85],
  [-.23,.10,.09,.07,.9], [.23,.10,.09,.07,.9], [0,.31,.17,.09,.95],
  [0,.95,.21,.09,.65], [-.51,.85,.12,.08,.6], [.51,.85,.12,.08,.6],
]

// One shared read, even for four people. No full-resolution pixel readback.
// The sampler is cleared after reading so no previous frame is retained.
export function createSampler() {
  const canvas = new OffscreenCanvas(192, 144)
  const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false })
  return source => {
    const { width: w, height: h } = canvas
    ctx.drawImage(source, 0, 0, w, h)
    const data = ctx.getImageData(0, 0, w, h).data
    ctx.clearRect(0, 0, w, h)
    return { data, w, h }
  }
}

function sampleColors(pixels, cx, cy, width, height, roll, aspect) {
  const { data, w, h } = pixels
  const cos = Math.cos(roll), sin = Math.sin(roll)
  const values = new Float32Array(patches.length * 3)
  for (let i = 0; i < patches.length; i++) {
    const [x, y, rx, ry] = patches[i]
    let count = 0, r = 0, g = 0, b = 0
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const u = width * (x + dx * rx), v = height * (y + dy * ry)
      const ix = Math.floor((cx + (u * cos - v * sin) / aspect) * w)
      const iy = Math.floor((cy + u * sin + v * cos) * h)
      if (ix < 0 || ix >= w || iy < 0 || iy >= h) continue
      const pos = (iy * w + ix) * 4
      r += data[pos]
      g += data[pos + 1]
      b += data[pos + 2]
      count++
    }
    const k = i * 3
    if (count < 5) { values[k] = NaN; continue }
    values[k] = (r + 2*g + b) / (4*count)
    values[k + 1] = (r - g) / count
    values[k + 2] = (b - g) / count
  }
  return values
}

// Match in full, unmirrored camera coordinates measured in units of source
// height. Both the CSS crop and the preview's mirror button may change at any time.
export function describe(points, pixels, aspect, crop = {}) {
  const sx = crop.scaleX || 1, sy = crop.scaleY || 1
  const cx = (points[10].x + points[152].x) / 2
  const cy = (points[10].y + points[152].y) / 2
  const segment = (a,b) => Math.hypot((points[a].x - points[b].x)*aspect, points[a].y - points[b].y)
  const height = segment(10,152)
  const width = Math.max(segment(234,454), height * .68)
  const roll = Math.atan2(points[263].y - points[33].y, (points[263].x - points[33].x)*aspect)
  const size = (.7 * height + .3 * width) / sy
  const colors = pixels ? sampleColors(pixels,cx,cy,width,height,roll,aspect) : null
  return {x:(cx - .5)*aspect/sy + .5*aspect*sx/sy, y:(cy - .5)/sy + .5, size, colors}
}

function difference(a, b) {
  if (!a || !b) return null
  let sum = 0, weights = 0
  for (let k = 0; k < a.length; k += 3) {
    if (Number.isNaN(a[k]) || Number.isNaN(b[k])) continue
    const weight = patches[k/3][4]
    const brightness = Math.abs(a[k] - b[k])
    const chroma = Math.hypot(a[k+1] - b[k+1], a[k+2] - b[k+2])
    // Cap the impact of a single contaminated patch, e.g. background or hair.
    sum += weight * Math.min(2.3, (brightness + chroma * 1.3) / 52)
    weights += weight
  }
  return weights >= 3 ? sum / weights : null
}

function matchCost(track, sample, now, appearance, distinctive) {
  const dt = (now - track.time) / 1000
  const scale = .5 * (sample.size + track.size)
  const lag = Math.min(dt, .5)
  const predicted = {x: track.x + track.vx * lag, y: track.y + track.vy * lag}
  const shift = distance(track,sample) / scale
  const error = distance(predicted,sample) / scale
  const motion = (.88*error + .12*shift) / (1 + 4.5*dt)
  const growth = Math.abs(Math.log(track.size / sample.size))
  // For sufficiently distinct clothing and hair, a very close visual match
  // can survive a camera stutter, abrupt side change or a brief obstruction.
  const cost = distinctive && growth < .18 ? Math.min(motion,.24) : motion
  return cost + 1.15 * growth + (appearance ?? 0) * (dt > .12 ? 2.1 : 1.55) + Math.min(.38, dt * .45)
}

function assign(tracks, observations, now) {
  // At most four faces: enumerating all one-to-one matchings is bounded
  // (209 possibilities including unmatched detections). This avoids a greedy
  // decision for one person stealing the best ID for the next person.
  const visual = observations.map(obs => tracks.map(track => difference(track.colors,obs.colors)))
  const costs = observations.map((obs,i) => tracks.map((track,j) => {
    // Require a clear *mutual* best match before appearance can override
    // continuity. Similar clothing/hair leaves motion as the primary cue.
    const score = visual[i][j]
    const distinctive = tracks.length > 1 && score != null && score < .24 &&
      visual[i].every((other,k) => j === k || (other != null && other > score + .21)) &&
      visual.every((row,k) => i === k || (row[j] != null && row[j] > score + .21))
    return matchCost(track,obs,now,score,distinctive)
  }))
  const result = []
  let best, bestCost = Infinity
  function visit(i, mask, total) {
    if (total >= bestCost) return
    if (i === costs.length) {
      bestCost = total
      best = result.slice()
      return
    }
    for (let j = 0; j < tracks.length; j++) {
      if (mask & (1 << j)) continue
      result[i] = tracks[j]
      visit(i + 1,mask | (1 << j),total + costs[i][j])
    }
    result[i] = null
    visit(i+1,mask,total + 2.65)
  }
  visit(0,0,0)
  return best
}

export class Association {
  constructor() { this.reset() }
  reset() {
    this.nextId = 1
    this.active = []
  }
  get tracks() {
    return this.active.map(({id,visible}) => ({id,visible}))
  }
  update(observations, now) {
    const tracks = this.active.filter(track => now - track.time <= LOST_MS)
    const matches = assign(tracks,observations,now)
    for (const track of tracks) track.visible = false
    const ids = observations.map((obs,i) => {
      const track = matches[i]
      if (!track) {
        const id = this.nextId++
        tracks.push({x:obs.x,y:obs.y,size:obs.size,colors:obs.colors?.slice(),id,time:now,visible:true,vx:0,vy:0})
        return id
      }
      const dt = (now - track.time) / 1000
      if (dt > .001 && dt < .24 && distance(track,obs) < obs.size) {
        const gain = 1 - Math.exp(-dt / .062)
        const speed = 6 * obs.size
        track.vx += gain * (clamp((obs.x-track.x)/dt,-speed,speed) - track.vx)
        track.vy += gain * (clamp((obs.y-track.y)/dt,-speed,speed) - track.vy)
      } else {
        track.vx = track.vy = 0
      }
      // Avoid learning a neighbour's appearance during an overlap.
      const crowded = observations.some((other,j) =>
        j !== i && distance(obs,other) < .95 * Math.max(obs.size,other.size))
      if (!crowded && obs.colors) {
        if (!track.colors) track.colors = obs.colors.slice()
        const alpha = clamp(1 - Math.exp(-dt/.55),.015,.2)
        for (let j = 0; j < obs.colors.length; j += 3) {
          if (Number.isNaN(obs.colors[j])) continue
          const blend = Number.isNaN(track.colors[j]) ? 1 : alpha
          for (let k = j; k < j+3; k++) {
            track.colors[k] = blend === 1 ? obs.colors[k] : track.colors[k] + blend * (obs.colors[k] - track.colors[k])
          }
        }
      }
      Object.assign(track,{x:obs.x,y:obs.y,size:obs.size,time:now,visible:true})
      return track.id
    })
    this.active = tracks.sort((a,b) => b.time-a.time || a.id-b.id)
      .slice(0,MAX_FACES).sort((a,b)=>a.id-b.id)
    return ids
  }
}
