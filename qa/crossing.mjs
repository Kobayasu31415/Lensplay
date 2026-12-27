// Run with "node qa/crossing.mjs" on a Mac with Chrome installed.
// Uses only the portraits in qa/fixtures. No camera or CDN is needed.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'

const vite = await createServer({
  root: resolve(import.meta.dirname, '..'),
  configFile: false,
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser
try {
  await vite.listen()
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ permissions: [], serviceWorkers: 'block' })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname !== '/crossing.html') return route.continue()
    return route.fulfill({
      contentType: 'text/html',
      headers: { 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'" },
      body: '<!doctype html><title>Lensplay tracking test</title>',
    })
  })
  await page.goto(origin + '/crossing.html')
  const report = await page.evaluate(async () => {
    const { createTracker } = await import('/src/tracking.js')
    const photo = new Image()
    photo.src = '/qa/fixtures/pair.png'
    await photo.decode()
    const tracker = await createTracker()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { alpha: false })
    let ms = 0
    const detect = (mirrored = false, crop) =>
      tracker.detect(canvas, ms += 1000 / 30, canvas.width, canvas.height, mirrored, crop)
    const ensure = (condition, text) => { if (!condition) throw Error(text) }
    try {
      // Locate each source portrait once; the expected destinations below are
      // derived from the drawing transforms, never from the IDs under test.
      canvas.width = photo.width
      canvas.height = photo.height
      ctx.drawImage(photo, 0, 0)
      const subjects = detect().slice().sort((a, b) => a.center.x - b.center.x)
      ensure(subjects.length === 2, 'Expected two faces in pair.png, saw ' + subjects.length)
      const w = canvas.width = 960, h = canvas.height = 720, size = 164
      function render(positions, mirror = false) {
        ctx.fillStyle = '#534956'
        ctx.fillRect(0, 0, w, h)
        for (let i = 0; i < positions.length; i++) {
          if (!positions[i]) continue
          const { center, width } = subjects[i % 2]
          const [x, y] = positions[i]
          const scale = size / width
          ctx.save()
          ctx.beginPath()
          ctx.ellipse(x, y, size * .77, size * 1.08, 0, 0, Math.PI * 2)
          ctx.clip()
          ctx.drawImage(photo, x - center.x * scale, y - center.y * scale, photo.width * scale, photo.height * scale)
          ctx.restore()
        }
        const faces = detect(mirror)
        ensure(new Set(faces.map(f => f.id)).size === faces.length, 'Duplicate ID in one frame')
        ensure(faces.every(f => Number.isInteger(f.id) && f.id > 0 && f.points.length === 478), 'Invalid tracking result')
        return faces
      }
      function idsAt(faces, positions, mirror = false) {
        return positions.map(p => {
          if (!p) return null
          const x = mirror ? w - p[0] : p[0]
          return faces.find(f => Math.hypot(x - f.center.x, p[1] - f.center.y) < size * .38)?.id ?? null
        })
      }
      function begin(positions) {
        render([])
        tracker.reset()
        let faces
        for (let i = 0; i < 4; i++) faces = render(positions)
        const ids = idsAt(faces, positions)
        ensure(faces.length === positions.length && ids.every(Boolean),
          'Failed to acquire all ' + positions.length + ' initial faces: ' + JSON.stringify(ids))
        return ids
      }
      const results = []
      const start = [[200, 360], [760, 360]]
      for (const mode of ['visible', 'dropout', 'overlap']) {
        const ids = begin(start)
        let blocked = 0, verified = 0
        for (let step = 1; step <= 40; step++) {
          const x = 200 + 14 * step
          const dy = mode === 'visible' ? 155 * Math.sin(Math.PI * step / 40) : 0
          // First force a half-second dropout, then let B physically cover A.
          const close = Math.abs(w - 2 * x) < 220
          const missing = mode === 'dropout' && close
          const overlap = mode === 'overlap' && close
          const positions = [missing ? null : [x, 360 - dy], [w - x, 360 + dy]]
          const faces = render(positions)
          const observed = idsAt(faces, positions)
          blocked += Number(faces.length === 1)
          ensure(faces.every(f => ids.includes(f.id)), mode + ' new identity at frame ' + step)
          for (let i = 0; i < 2; i++) {
            if (!positions[i] || (i === 0 && overlap && faces.length === 1)) continue
            ensure(observed[i] === ids[i], mode + ' frame ' + step + ' expected ' + ids + ', saw ' + observed)
            verified++
          }
          if (!overlap) ensure(faces.length === (missing ? 1 : 2), mode + ' unexpected detection count at frame ' + step)
        }
        const end = [start[1], start[0]]
        const reflected = idsAt(render(end, true), end, true)
        ensure(ids.every((id, i) => reflected[i] === id), 'Mirror changed IDs: ' + ids + ' to ' + reflected)
        results.push({ mode, ids, verified, hiddenFrames: blocked, mirrored: true })
      }
      // A sudden swap from rest, with no motion clues to aid matching.
      const ids = begin(start)
      const reversed = [start[1], start[0]]
      const swapped = idsAt(render(reversed), reversed)
      ensure(swapped.every((id, i) => id === ids[i]), 'Abrupt swap changed IDs')
      for (let n = 0; n < 4; n++) render(start)
      // Staggered exits and returns while both briefly leave the frame.
      for (const [a, b] of [[true, false], [false, false], [false, true], [true, true]]) {
        const positions = [a ? start[0] : null, b ? start[1] : null]
        for (let n = 0; n < 6; n++) {
          const seen = idsAt(render(positions), positions)
          ensure(seen.every((id, i) => id === (positions[i] ? ids[i] : null)), 'Staggered return lost ID')
        }
      }
      // A cropped preview window changes the output aspect, not the person.
      const original = await createImageBitmap(canvas)
      for (const [width, height] of [[760, 720], [1280, 720]]) {
        canvas.width = width
        canvas.height = height
        const scale = Math.max(width / w, height / h)
        const x = (width - w * scale) / 2, y = (height - h * scale) / 2
        ctx.drawImage(original, x, y, w * scale, h * scale)
        const faces = detect(false, { scaleX: w * scale / width, scaleY: h * scale / height })
        const seen = idsAt(faces, start.map(([u, v]) => [u * scale + x, v * scale + y]))
        ensure(seen.every((id, i) => id === ids[i]), 'Crop changed IDs: ' + ids + ' to ' + seen)
      }
      original.close()
      canvas.width = w
      canvas.height = h
      // Repeated portraits exercise motion continuity at capacity, with
      // all four faces travelling clockwise to the next corner.
      const corners = [[220, 180], [740, 180], [220, 540], [740, 540]]
      const four = begin(corners)
      for (let n = 1; n <= 40; n++) {
        const moved = corners.map((p, i) => {
          const next = corners[[1, 3, 0, 2][i]]
          return p.map((v, j) => v + (next[j] - v) * n / 40)
        })
        const seen = idsAt(render(moved), moved)
        ensure(seen.every((id, i) => id === four[i]), '4-face motion changed IDs at frame ' + n)
      }
      return { delegate: tracker.delegate, crossings: results, abrupt: true, staggered: true, crop: true, four }
    } finally {
      tracker.close()
    }
  })
  console.log('Face tracking OK', JSON.stringify(report))
} finally {
  await browser?.close()
  await vite.close()
}
