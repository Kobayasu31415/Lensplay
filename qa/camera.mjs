// The app opens straight into the camera, and says why when it cannot.
import { _electron as electron } from 'playwright-core'
import exe from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const scratch=(process.env.QA_DIR||'..')+'/'
const open=async(...flags)=>{
  const profile=fs.mkdtempSync(path.resolve(scratch+'camera-'))
  const app=await electron.launch({executablePath:process.env.TEST_APP||exe,args:['--user-data-dir='+profile,...flags,'--no-first-run',...process.env.TEST_APP?[]:['.']]})
  const win=await app.firstWindow({timeout:12000})
  win.setDefaultTimeout(8000)
  const title=text=>win.locator('#cameraState h2').getByText(text,{exact:true}).waitFor()
  const live=()=>win.locator('#stage.streaming').waitFor()
  return {app,win,title,live,retry:()=>win.locator('#cameraState button').click(),shot:name=>win.screenshot({path:scratch+name+'.png',scale:'css'})}
}
const film='--use-file-for-fake-video-capture='+path.resolve(scratch+'solo.y4m')

let t=await open('--use-fake-device-for-media-stream',film)
try {
  const {app,win,title,live,retry,shot}=t
  await live()
  await win.getByText('顔を検出',{exact:true}).waitFor()
  assert.equal(await win.locator('#cameraState').isVisible(),false)
  for(const file of ['demo.png','pair.png','solo.png'])
    assert.equal(await win.evaluate(f=>fetch('/'+f).then(r=>r.status),file),404)
  await win.locator('#cameraList').click()
  assert(!(await win.locator('#cameraMenu').innerText()).includes('デモ'))
  await win.keyboard.press('Escape')
  console.log('opens live, no demo picture ok')

  await win.locator('#cameraToggle').click()
  await title('カメラを停止しています')
  assert.equal(await win.locator('#shutter').isDisabled(),true)
  await win.keyboard.press('Meta+l')
  await win.keyboard.insertText('ctx.fillStyle="#ff0000"; ctx.fillRect(0,0,W,H)')
  await win.keyboard.press('Meta+Enter')
  await win.waitForFunction(()=>document.querySelector('#status').textContent==='適用中')
  await retry()
  await live()
  await win.waitForFunction(()=>document.querySelector('#preview').getContext('2d').getImageData(1,1,1,1).data[0]===255)
  console.log('edits while stopped apply after restart ok')

  // macOS answers, replaced in the main process.
  const access=(status,granted=false)=>app.evaluate(({ipcMain},[status,granted])=>{
    globalThis.asked=0
    for(const name of ['camera-access','ask-camera-access'])ipcMain.removeHandler('lens:'+name)
    ipcMain.handle('lens:camera-access',()=>status)
    ipcMain.handle('lens:ask-camera-access',async()=>{globalThis.asked++;await new Promise(r=>setTimeout(r,700));return granted})
  },[status,granted])
  await win.locator('#cameraToggle').click()
  await access('denied')
  await retry()
  await title('カメラの使用が許可されていません')
  assert.match(await win.locator('#cameraState p').innerText(),/システム設定/)
  await shot('denied')
  await access('restricted')
  await retry()
  await title('この Mac ではカメラの使用が制限されています')
  await access('not-determined',false)
  await retry()
  await win.getByText('macOS の確認画面で、カメラの使用を許可してください。').waitFor()
  await title('カメラの使用が許可されていません')
  await access('not-determined',true)
  await retry()
  await live()
  assert.equal(await app.evaluate(()=>globalThis.asked),1)
  console.log('macOS permission: denied, restricted, first question ok')

  // A failed switch keeps the running camera and explains itself.
  await access('granted')
  await win.evaluate(()=>{
    const media=navigator.mediaDevices
    window.realCamera=media.getUserMedia.bind(media)
    media.getUserMedia=async()=>{throw new DOMException('busy','NotReadableError')}
  })
  await win.locator('#cameraList').click()
  await win.locator('#cameraMenu button').first().click()
  await win.locator('#cameraAlert').getByText(/ほかのアプリ/).waitFor()
  await live()
  await win.locator('#cameraToggle').click()
  await retry()
  await title('カメラを開始できませんでした')
  // A stream without a single frame, such as a closed MacBook.
  await win.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{
    const canvas=document.createElement('canvas')
    return window.silent=canvas.captureStream(0)
  }})
  await retry()
  await win.locator('#cameraState h2').getByText('カメラから映像が届きません').waitFor({timeout:14000})
  assert.equal(await win.evaluate(()=>window.silent.active),false)
  await win.evaluate(()=>{navigator.mediaDevices.getUserMedia=window.realCamera})
  await retry()
  await live()
  await win.evaluate(()=>{navigator.mediaDevices.getUserMedia=async o=>window.last=await window.realCamera(o)})
  await win.locator('#cameraToggle').click()
  await retry()
  await live()
  await win.evaluate(()=>window.last.getVideoTracks()[0].dispatchEvent(new Event('ended')))
  await title('カメラの接続が切れました')
  await retry()
  await live()
  console.log('busy, no frames, disconnect, recovery ok')
} catch(e) { await t.shot('camerafail'); throw e } finally { await t.app.close() }

t=await open('--use-fake-device-for-media-stream=device-count=0')
try {
  await t.title('カメラが見つかりません')
  await t.shot('nocamera')
  console.log('no camera at launch ok')
} catch(e) { await t.shot('camerafail'); throw e } finally { await t.app.close() }
