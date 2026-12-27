// Exercise the full UI with two people on a virtual camera.
import { _electron as electron } from 'playwright-core'
import exe from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const scratch=(process.env.QA_DIR||'..')+'/'
const profile=fs.mkdtempSync(path.resolve(scratch+'multi-'))
const app=await electron.launch({executablePath:process.env.TEST_APP||exe,args:['--user-data-dir='+profile,'--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+path.resolve(scratch+'pair.y4m'),'--no-first-run',...process.env.TEST_APP?[]:['.']]})
const win=await app.firstWindow({timeout:12000})
const errors=[]
try {
  win.setDefaultTimeout(4500)
  win.on('pageerror',e=>errors.push(e))
  const click=sel=>win.locator(sel).click()
  const text=sel=>win.locator(sel).innerText()
  const name=id=>'[data-person="'+id+'"] span'
  const at=id=>'#heads [data-id="'+id+'"]'
  const person=id=>click('[data-person="'+id+'"]')
  const card=async id=>{
    await click('.card[title="'+id+'"]')
    await status('適用中')
  }
  const status=async value=>win.waitForFunction(v=>document.getElementById('status').textContent===v,value)
  const program=async code=>{
    await win.keyboard.press('Meta+l')
    await win.keyboard.insertText(code)
    await win.keyboard.press('Meta+Enter')
    await status('適用中')
  }
  const pixel=async (x,y,color)=>win.waitForFunction(([x,y,c])=>{
    const canvas=document.querySelector('#preview')
    const data=canvas.getContext('2d').getImageData(canvas.width*x,canvas.height*y,1,1).data
    return [...data].slice(0,3).join(',')===c
  },[x,y,color])
  await win.waitForFunction(()=>document.getElementById("trackerText").textContent==="2人を検出",null,{timeout:12000})
  await status('適用中')
  await person(2)
  await card('メガネ')
  await person(1)
  await win.waitForTimeout(450)
  assert.equal(await win.locator('header .brand').count(),1)
  assert.equal(await win.locator('header .brand').evaluate(img=>img.complete && img.naturalWidth===128),true)
  assert(!(await text('header')).includes('Lensplay'))
  assert.equal(await win.locator('#cards .card').count(),6)
  await win.screenshot({path:scratch+'duo.png',scale:'css'})
  assert.equal(await text(name(1)),'猫耳')
  assert.equal(await text(name(2)),'メガネ')
  await click(at(2))
  assert.equal(await text('#filename'),'メガネ.js')
  await card('メッシュ')
  assert.equal(await text(name(1)),'猫耳')
  assert.equal(await text(name(2)),'メッシュ')
  await win.waitForTimeout(160)
  await win.screenshot({path:scratch+'wire.png',scale:'css'})
  await click('#mirror')
  await win.waitForTimeout(300)
  assert((await win.locator(at(1)).boundingBox()).x>(await win.locator(at(2)).boundingBox()).x)
  assert.equal(await text(name(1)),'猫耳')
  assert.equal(await text(name(2)),'メッシュ')
  await win.screenshot({path:scratch+'swap.png',scale:'css'})
  await click('#mirror')
  await click('#labels')
  assert.equal(await win.locator('#heads').isVisible(),false)
  await click('#labels')
  const stage=await win.locator('#stage').boundingBox()
  await win.mouse.click(stage.x+stage.width*.25,stage.y+stage.height*.51)
  assert.equal(await text('#filename'),'猫耳.js')
  await click('#noFilter')
  assert.equal(await text(name(1)),'なし')
  assert.equal(await text(name(2)),'メッシュ')
  await click('#allPeople')
  await card('メガネ')
  assert.equal(await text(name(1)),'メガネ')
  assert.equal(await text(name(2)),'メガネ')
  await win.keyboard.press('Meta+n')
  await program('if (faces.length !== 2) return; ctx.fillStyle = face.id === 1 ? "#ff0000" : "#0000ff"; ctx.fillRect(face.id === 1 ? 0:W/2,0,W/2,H)')
  await pixel(.25,.5,'255,0,0')
  await pixel(.75,.5,'0,0,255')
  await person(1)
  await program('ctx.fillStyle="#00ff00"; ctx.fillRect(0,0,W,H)')
  assert.notEqual(await text(name(1)),await text(name(2)))
  await pixel(.25,.5,'0,255,0')
  await pixel(.75,.5,'0,0,255')
  await person(2)
  await program('ctx.fillStyle="#ff00ff"; ctx.fillRect(0,0,W,H)')
  await pixel(.75,.5,'255,0,255')
  await pixel(.25,.5,'0,255,0')
  await click('#mirror')
  await pixel(.75,.5,'0,255,0')
  await pixel(.25,.5,'255,0,255')
  await win.waitForTimeout(3200)
  await click('#mirror')
  await pixel(.25,.5,'0,255,0')
  await pixel(.75,.5,'255,0,255')
  await click('#inspect')
  await win.evaluate(()=>{navigator.clipboard.writeText=async s=>{window.copied=s}})
  await win.mouse.click(stage.x+stage.width*.25,stage.y+stage.height*.54)
  assert.match(await win.evaluate(()=>window.copied),/face.points/)
  assert.equal(await win.locator('[data-person="1"]').getAttribute('aria-pressed'),'true')
  await click('#inspect')
  assert.deepEqual(errors,[])
  console.log('Two subjects: target switching, mirror, ID-specific custom programs, independent state, individual bypass, shared assignment, inspection OK')
} catch(e) {
  console.log((await win.locator('body').innerText()).slice(0,500))
  await win.screenshot({path:scratch+'multifail.png',scale:'css'})
  throw e
}finally{await app.close()}
