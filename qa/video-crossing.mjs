// Run node qa/video-crossing.mjs after building. TEST_APP can name the packaged binary.
import { _electron as electron } from 'playwright-core'
import exe from 'electron'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '..')
const scratch = mkdtempSync(resolve(process.env.QA_DIR || root + '/..', 'video-crossing-'))
const movie = scratch + '/crossing.y4m'
let app
try {
  // Mirrored preview: the source's right portrait (#1) passes in front of #2 twice.
  const dx = '488*(clip((t-2)/1.6,0,1)-clip((t-5)/1.6,0,1))'
  const graph = [
    '[1:v]split[a][b]',
    '[a]crop=440:610:186:250,scale=272:376[left]',
    '[b]crop=440:610:900:220,scale=272:376[right]',
    "[0:v][left]overlay=x='100+" + dx + "':y=172[back]",
    "[back][right]overlay=x='588-" + dx + "':y=172,format=yuv420p"
  ].join(';')
  execFileSync('ffmpeg', ['-loglevel','error','-f','lavfi','-i','color=c=0x534956:s=960x720:r=24:d=8',
    '-loop','1','-framerate','24','-i',root+'/qa/fixtures/pair.png','-filter_complex',graph,'-t','8',movie])
  app = await electron.launch({executablePath: process.env.TEST_APP || exe, args: [
    '--user-data-dir=' + scratch + '/profile', '--no-first-run',
    '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + movie,
    ...process.env.TEST_APP ? [] : [root]
  ]})
  const win = await app.firstWindow({timeout: 10000})
  win.setDefaultTimeout(6000)
  await win.locator('#stage.streaming').waitFor({timeout:12000})
  await win.getByText('2人を検出',{exact:true}).waitFor()
  // Everything has loaded. Reopen the camera to play the movie from its start.
  await win.locator('#cameraToggle').click()
  await win.locator('#cameraToggle').click()
  await win.locator('#stage.streaming').waitFor()
  await win.getByText('2人を検出',{exact:true}).waitFor()
  for (const [id, name] of [[1, '猫耳'], [2, 'メガネ']]) {
    await win.locator('button[data-person="' + id + '"]').click()
    await win.locator('.card[title="' + name + '"]').click()
    await win.getByText('適用中',{exact:true}).waitFor()
  }
  const phases = await win.evaluate(async () => {
    const $ = s => document.querySelector(s)
    const canvas = $('#preview'), {width, height} = canvas
    const ctx = canvas.getContext('2d')
    const box = canvas.getBoundingClientRect()
    const x = el => (el.getBoundingClientRect().left - box.left + el.offsetWidth/2) / box.width
    const events = []
    const start = performance.now()
    while (performance.now() - start < 10500 && events.length < 5) {
      await new Promise(requestAnimationFrame)
      const one = $('#heads button[data-id="1"]'), two = $('#heads button[data-id="2"]')
      if (!one || !two || one.hidden || !one.title.includes('猫耳') || !two.title.includes('メガネ')
          || document.querySelectorAll('#heads button').length !== 2) throw Error('Identity or filter changed: ' + events)
      if (two.hidden) {
        if (events.length % 2) events.push('occluded')
        continue
      }
      const left = events.length !== 2
      if (events.length % 2 || x(left ? one : two) > .32 || x(left ? two : one) < .68) continue
      // Verify actual preset colors on the moving faces, not just label order.
      const data = ctx.getImageData(0, 0, width, height).data
      const pink = [0, 0], glasses = [0, 0]
      for (let i = 0; i < data.length; i += 4) {
        const half = Number(i / 4 % width >= width / 2)
        if (data[i] === 255 && data[i+1] === 145 && data[i+2] === 180) pink[half]++
        if (data[i] === 25 && data[i+1] === 22 && data[i+2] === 34) glasses[half]++
      }
      const ear = Number(!left)
      if (pink[ear] > 150 && pink[1-ear] < 100 && glasses[1-ear] > 150 && glasses[ear] < 100)
        events.push(left ? 'cat-left' : 'cat-right')
    }
    return events
  })
  assert.deepEqual(phases, ['cat-left','occluded','cat-right','occluded','cat-left'])
  console.log('Virtual camera crossing OK:', phases.join(' → '))
} finally {
  await app?.close()
  if (process.env.KEEP_TEST) console.log('Virtual camera test:', scratch)
  else rmSync(scratch,{recursive:true,force:true})
}
