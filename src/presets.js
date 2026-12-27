// Each source string is the editable body of the per-frame drawing function.
const cat = `// 猫耳とひげ
if (!face) return

const fur = "#272332"
const pink = "#ff91b4"
const size = 1     // 耳の大きさ
const lift = 28    // 耳を上げる量

// 顔の幅を 100 として左右に描く
for (const side of [-1, 1]) {
  onFace("forehead", () => {
    ctx.scale(side, 1)
    ctx.translate(36, -lift)
    ctx.scale(size, size)

    // ときどき片耳をぴくっと動かす
    const twitch = Math.sin(t * 1.8 + side) ** 24
    ctx.rotate(0.08 * face.smile + 0.18 * twitch)
    drawEar()
  })

  // 鼻の横から、ひげを 3 本
  onFace("nose", () => {
    ctx.scale(side, 1)
    ctx.lineCap = "round"
    ctx.strokeStyle = "white"
    ctx.lineWidth = 1.2
    ctx.shadowColor = "#41122c88"
    ctx.shadowBlur = face.width / 100
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath()
      ctx.moveTo(24, i * 5 - 2)
      ctx.quadraticCurveTo(43, i * 9 - 4, 64 - i * i * 4, i * 15)
      ctx.stroke()
    }
  })
}

// SVG パスで耳の形を指定
function drawEar() {
  const ear = new Path2D(
    "M-24 -3 Q-11 -28 11 -44 Q17 -48 20 -34 " +
    "Q25 -13 21 14 L16 9 L17 14 Q3 2 -11 1 L-8 -1 Z"
  )
  const inner = new Path2D(
    "M-13 -6 Q-2 -22 12 -35 Q18 -21 15 4 " +
    "L10 -2 L10 2 Q2 -4 -5 -4 L-3 -6 Z"
  )
  ctx.lineJoin = "round"
  ctx.lineWidth = 2.3
  ctx.strokeStyle = "#fff9fc"
  ctx.stroke(ear)
  ctx.fillStyle = fur
  ctx.fill(ear)
  ctx.fillStyle = pink
  ctx.fill(inner)
  ctx.fillStyle = "#ffe1ed"
  ctx.fill(new Path2D("M-5 -9 L6 -21 L5 -14 L10 -18 L9 -7 Z"))
}`

const glasses = `// カラーレンズのメガネ
if (!face) return

const frame = "#191622"
const tint = "#ae72ff85"
const size = 1
const thickness = 2.8

// 目の間隔と傾きに合わせて描く
const unit = face.eyeDistance / 44
ctx.save()
ctx.translate(face.eyes.x, face.eyes.y)
ctx.rotate(face.angle)
ctx.scale(unit, unit)
ctx.strokeStyle = frame
ctx.lineWidth = thickness
ctx.lineJoin = "round"
ctx.stroke(new Path2D("M-6 -3 Q0 -7 6 -3"))

const lens = new Path2D(
  "M-17 -8 C-13 -16 10 -16 21 -12 " +
  "Q21 10 10 14 C-8 20 -18 11 -17 -8 Z"
)
for (const side of [-1, 1]) {
  ctx.save()
  ctx.scale(side, 1)
  ctx.translate(22, 0)
  ctx.scale(size, size)

  const glass = ctx.createLinearGradient(0, -14, 0, 16)
  glass.addColorStop(0, "#211545e8")
  glass.addColorStop(0.6, tint)
  glass.addColorStop(1, "#ffadb86b")
  ctx.fillStyle = glass
  ctx.fill(lens)
  ctx.stroke(lens)

  // ゴールドの金具と光の反射
  ctx.fillStyle = "#ffd895"
  ctx.fillRect(17, -10.5, 3, 1.2)
  ctx.clip(lens)
  ctx.fillStyle = "#ffffff4d"
  ctx.fill(new Path2D(
    "M-13 6 L1 -17 H6 L-8 6 Z M-5 6 L9 -17 H11 L-3 6 Z"
  ))
  ctx.restore()
}
ctx.restore()`

const mesh = `// 478 点のフェイスメッシュ
if (!face) return

const color = "#69ffda"
const weight = Math.max(0.9, face.width / 310)
const opacity = 0.84

// 背景を少し暗くする
ctx.fillStyle = "#02131673"
ctx.fillRect(0, 0, W, H)
mesh(color, weight, opacity)

// 瞳の位置を強調
ctx.save()
ctx.strokeStyle = color
ctx.lineWidth = weight * 2
for (const index of [468, 473]) {
  const p = face.points[index]
  ctx.beginPath()
  ctx.arc(p.x, p.y, face.width * 0.038, 0, 2 * Math.PI)
  ctx.stroke()
}
ctx.restore()`

const cyber = `// スキャンラインとネオンバイザー
const neon = "#3efcff"
const speed = 1.8
filter("grayscale(1) contrast(1.25) brightness(0.85)")

ctx.fillStyle = "#00193552"
ctx.fillRect(0, 0, W, H)
ctx.fillStyle = "#05082040"
const step = Math.max(3, Math.round(H / 220))
for (let y = 0; y < H; y += step) {
  ctx.fillRect(0, y, W, 1)
}
if (!face) return

// バイザーを両目に合わせる
const unit = face.width / 100
ctx.save()
ctx.translate(face.eyes.x, face.eyes.y)
ctx.rotate(face.angle)
ctx.scale(unit, unit)
const visor = new Path2D(
  "M-51 -11 H51 L47 7 L39 12 H10 L4 6 H-4 L-10 12 H-39 L-47 7 Z"
)
ctx.fillStyle = "#071633b8"
ctx.fill(visor)
ctx.strokeStyle = neon
ctx.shadowColor = neon
ctx.shadowBlur = 3 * unit
ctx.lineWidth = 0.8
ctx.stroke(visor)
ctx.fillStyle = neon
ctx.fillRect(-48, -9, 96, 0.6)

for (const side of [-1, 1]) {
  ctx.save()
  ctx.scale(side, 1)
  ctx.stroke(new Path2D("M35 -15 H54 V-4 M51 9 L44 16 H35"))
  for (let x = 12; x < 38; x += 2) {
    ctx.fillRect(x, 8, 0.7, x % 6 ? 1.2 : 2.2)
  }
  ctx.restore()
}

// 一筋の光を左右に往復させる
ctx.clip(visor)
const x = 48 * Math.sin(t * speed)
ctx.fillStyle = "#ff4f93"
ctx.shadowColor = ctx.fillStyle
ctx.fillRect(x - 0.65, -11, 1.3, 23)
ctx.restore()`

const blush = `// ハートとふんわりチーク
if (!face) return

const blush = "#ff4479"
const heart = new Path2D(
  "M0 6 C-14 -3 -4 -10 0 -5 C4 -10 14 -3 0 6 Z"
)

// 左右の頬の点を使う
for (const index of [50, 280]) {
  const side = (index === 50 ? -1 : 1) * (face.mirrored ? -1 : 1)
  onFace(face.points[index], () => {
    ctx.scale(side, 1)
    ctx.save()
    ctx.scale(1, 0.64)
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 18)
    glow.addColorStop(0, blush)
    glow.addColorStop(1, "#ffb9d000")
    ctx.globalAlpha = 0.6
    ctx.fillStyle = glow
    ctx.fillRect(-18, -18, 36, 36)
    ctx.restore()

    ctx.fillStyle = "white"
    ctx.fill(new Path2D("M0 4 Q0 0 -3 0 Q0 0 0 -4 Q0 0 3 0 Q0 0 0 4"))
    ctx.fillRect(-6, -3, 1.3, 1.3)
    ctx.fillRect(6, 1, 1.1, 1.1)

    // 笑うとハートが膨らむ
    const pulse = 0.8 + 0.45 * face.smile
    for (let i = 0; i < 3; i++) {
      ctx.save()
      const bob = 2 * Math.sin(t * 2 + i + side)
      ctx.translate(37 + i * 7, -13 - i * 18 + bob)
      ctx.rotate(0.38 - i * 0.29)
      const size = pulse * [0.7, 1.3, 0.5][i]
      ctx.scale(size, size)
      ctx.lineWidth = 2
      ctx.strokeStyle = "white"
      ctx.stroke(heart)
      ctx.fillStyle = i === 1 ? blush : "#ff98b9"
      ctx.fill(heart)
      ctx.restore()
    }
  })
}`

const sprout = `// ふたばのステッカー
if (!face) return

const leaf = "#adf46c"
const ink = "#193926"
const swing = 0.14

onFace("forehead", () => {
  ctx.translate(0, -34)
  ctx.rotate(swing * Math.sin(t * 2.5))
  ctx.lineJoin = "round"
  ctx.lineCap = "round"

  // 茎と葉っぱをペンで描く
  const stem = new Path2D("M0 0 Q6 -14 0 -23")
  const leaves = new Path2D(
    "M0 -23 C-14 -17 -25 -22 -28 -38 Q-8 -42 0 -23 Z " +
    "M0 -23 Q6 -47 29 -45 Q29 -21 0 -23 Z"
  )
  for (const color of ["white", ink]) {
    ctx.strokeStyle = color
    ctx.lineWidth = color === ink ? 2.6 : 5.5
    ctx.stroke(stem)
    ctx.stroke(leaves)
  }
  ctx.fillStyle = leaf
  ctx.fill(leaves)
  ctx.lineWidth = 1.2
  ctx.stroke(new Path2D("M-16 -31 L0 -23 L17 -35"))
})

onFace("forehead", () => {
  // きらめきを散らす
  const star = new Path2D("M0 -7 L2 -2 L6 0 L2 2 L0 7 L-2 2 L-6 0 L-2 -2 Z")
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(42 * side, -39 + 9 * side)
    const k = 1 + 0.25 * Math.sin(t * 4 + side)
    ctx.scale(k, k)
    ctx.fillStyle = "#ffdf60"
    ctx.lineWidth = 1.2
    ctx.strokeStyle = ink
    ctx.fill(star)
    ctx.stroke(star)
    ctx.restore()
  }
})`

// Upgrade only untouched stock programs from 1.0. Edited code is preserved.
export const originalPrograms = { mesh, cyber }
const multiMesh=mesh.replace('ctx.fillStyle = "#02131673"\nctx.fillRect(0, 0, W, H)',
  'if (isFirst && !individual) {\n  ctx.fillStyle = "#02131673"\n  ctx.fillRect(0, 0, W, H)\n}')
const multiCyber=cyber.replace(/filter\([\s\S]*?\nif \(!face\)/,chunk=>
  'if (isFirst && !individual) {\n'+chunk.split('\nif (!face)')[0].split('\n').map(l=>'  '+l).join('\n')+'\n}\nif (!face)')

export const presets = [
  { id: 'cat', name: '猫耳', title: 'Kitty', code: cat },
  { id: 'glasses', name: 'メガネ', title: 'Shades', code: glasses },
  { id: 'mesh', name: 'メッシュ', title: 'Wireframe', code: multiMesh },
  { id: 'cyber', name: 'ネオン', title: 'Neon', code: multiCyber },
  { id: 'blush', name: 'チーク', title: 'Blush', code: blush },
  { id: 'sprout', name: 'ふたば', title: 'Sprout', code: sprout }
]
