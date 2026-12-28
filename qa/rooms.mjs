// End-to-end smoke test over the public signaling network. No real mic or camera.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import path from 'node:path'
import {chromium} from 'playwright-core'
import {preview} from 'vite'
const scratch=mkdtempSync(path.resolve('../rooms-'))
const server=await preview({configFile:'web/vite.config.js',base:'/Lensplay/',preview:{port:4198}})
const url=process.env.ROOMS_URL||server.resolvedUrls.local[0]
let browser
const errors=[]
try{
  execFileSync('ffmpeg',['-loglevel','error','-y','-loop','1','-i','qa/fixtures/solo.png','-vf','scale=800:600,fps=24,format=yuv420p','-t','1',scratch+'/face.y4m'])
  browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    '--use-file-for-fake-video-capture='+scratch+'/face.y4m',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required']})
  const open=async(name,suffix='')=>{
    const p=await browser.newPage({viewport:{width:1320,height:850}})
    p.on('pageerror',e=>{errors.push(e);console.error(e)})
    p.on('console',m=>{if((m.type()==='error'||(m.type()==='warning'&&process.env.DEBUG_ROOMS))&&!/XNNPACK|WebSocket/.test(m.text()))console.log(name,m.text().slice(0,200))})
    p.setDefaultTimeout(12000)
    if(process.env.DEBUG_ROOMS)p.on('websocket', ws=>{
      let n=0
      ws.on('framereceived',event=>{
        if(n++>=6)return
        try{const [type,,ok,msg]=JSON.parse(event.payload);console.log(name,ws.url(),type,type==='OK'?[ok,msg]:'')}catch{}
      })
    })
    await p.goto(url+suffix)
    await p.fill('#nickname',name)
    return p
  }
  const wait=async (p,sel)=>p.locator(sel).waitFor({timeout:28000})
  const shot=(p,name)=>process.env.WEB_SHOTS?p.screenshot({path:process.env.WEB_SHOTS+'/'+name+'.png'}):null
  const camera=async p=>{
    await p.click('#cam')
    await wait(p,'#camera[data-faces="1"]')
  }
  const a=await open('Mika')
  await a.locator('#nickname').blur()
  await shot(a,'lobby')
  const id=await a.inputValue('#room'),pwd='a'
  assert.equal((await a.inputValue('#password')).length,14)
  await a.fill('#password','x'.repeat(96))
  assert.equal((await a.inputValue('#password')).length,96)
  await a.fill('#password',pwd)
  assert.match(id,/^[A-Z2-9]{4}(-[A-Z2-9]{4}){2}$/)
  await camera(a)
  await a.click('#mic')
  await wait(a,'#mic[aria-pressed=true]')
  await a.click('#submit')
  await wait(a,'#panel')
  await a.click('#invite')
  assert.equal(await a.textContent('#share-id'),id)
  assert.equal(await a.textContent('#share-pass'),pwd)
  await a.keyboard.press('Escape')
  const join=async(name,secret=pwd)=>{
    const p=await open(name,'#room='+id)
    assert.equal(await p.inputValue('#room'),id)
    assert.equal(await p.inputValue('#password'),'')
    await p.fill('#password',secret)
    await p.click('#submit')
    return p
  }
  const bad=await join('Wrong','')
  const denied=wait(bad,'#info.problem').then(async()=>{
    assert.equal(await bad.isVisible('#panel'),false)
    await bad.close()
    console.log('wrong password rejected')
  })
  const b=await join('Haru')
  await wait(b,'#panel')
  await camera(b)
  await b.click('#mic')
  const flowing=p=>p.waitForFunction(()=>document.querySelector('.remote video')?.videoWidth>0&&document.querySelector('.remote audio')?.currentTime>.1)
  await Promise.all([flowing(a),flowing(b)])
  await a.click('[data-id=glasses]')
  await wait(b,'[data-id=glasses][aria-pressed=true]')
  await b.click('[data-id=mesh]')
  await wait(a,'[data-id=mesh][aria-pressed=true]')
  await a.waitForTimeout(1300)
  await shot(a,'room')
  console.log('shared video + audio in both directions and filter changes OK')
  await b.click('#mic')
  await wait(a,'.remote .tag svg')
  await b.click('#mic')
  await a.waitForFunction(()=>!document.querySelector('.remote .tag svg')&&document.querySelector('.remote audio')?.srcObject?.active)
  await a.click('#cam')
  await wait(b,'.remote .avatar')
  await camera(a)
  await wait(b,'.remote video')
  const edit=async(p,code)=>{
    await p.locator('.cm-content').click()
    await p.keyboard.press('ControlOrMeta+a')
    await p.keyboard.insertText(code)
    await p.click('#run')
  }
  for(const id of ['cat','glasses','mesh','cyber','blush','sprout','none']){
    await a.click('[data-id='+id+']')
    await wait(b,'[data-id='+id+'][aria-pressed=true]')
    await b.click('#run')
    await b.waitForFunction(()=>!document.querySelector('#run').disabled)
    assert.equal(await b.isVisible('#issue'),false,await b.textContent('#issue'))
  }
  console.log('all presets, mic and camera toggles OK')
  await b.click('#new')
  await b.click('#switch-method')
  await b.fill('#newname','Test')
  await b.click('#add .primary')
  await wait(b,'#draft:not([hidden])')
  await b.click('#add .primary')
  await a.waitForFunction(()=>document.querySelector('#filename').textContent==='Test')
  const green='ctx.fillStyle="#18ee52"; ctx.fillRect(0,0,W,H)'
  await edit(a,green)
  const checkGreen=p=>p.waitForFunction(()=>document.querySelector('#camera').getContext('2d').getImageData(5,5,1,1).data[1]===238)
  await Promise.all([checkGreen(a),checkGreen(b)])
  await b.waitForFunction(()=>{
    const el=document.createElement('canvas').getContext('2d')
    el.drawImage(document.querySelector('.remote video'),0,0)
    const [r,g,b]=el.getImageData(5,5,1,1).data
    return g>215&&r<50&&b<120
  })
  console.log('new filter, overwrite and processed outgoing pixels OK')
  for(const code of ['ctx.fillRect(', 'while(true){}','fetch("https://example.org")','document.cookie']){
    await edit(a,code)
    await wait(a,'#issue')
    await checkGreen(b)
    assert.match(await b.locator('.cm-content').innerText(),/18ee52/)
  }
  await a.click('#reset')
  console.log('syntax errors, loop, network and DOM calls contained')
  const c=await join('Kai')
  await wait(c,'#panel')
  assert.equal(await c.textContent('#filename'),'Test')
  await camera(c)
  await checkGreen(c)
  for(const p of [a,b,c])await p.waitForFunction(()=>[...document.querySelectorAll('.remote video')].filter(v=>v.videoWidth>0&&!v.hidden).length===2)
  const d=await join('Yui')
  await wait(d,'#panel')
  await camera(d)
  await checkGreen(d)
  for(const p of [a,b,c,d])await p.waitForFunction(()=>[...document.querySelectorAll('.remote video')].filter(v=>v.videoWidth>0&&!v.hidden).length===3)
  console.log('4 participants all receiving 3 streams')
  await d.click('#hangup')
  await wait(c,'#grid[data-count="3"]')
  await c.setViewportSize({width:393,height:852})
  await shot(c,'mobile')
  assert.equal(await c.evaluate(()=>document.body.scrollWidth<=innerWidth),true)
  await a.click('#hangup')
  await wait(b,'#grid[data-count="2"]')
  await c.click('[data-id=blush]')
  await wait(b,'[data-id=blush][aria-pressed=true]')
  await denied
  await b.click('#hangup')
  await c.click('#hangup')
  console.log('late join, 3 peers, mobile viewport and host departure OK')
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
  rmSync(scratch,{recursive:true,force:true})
}
