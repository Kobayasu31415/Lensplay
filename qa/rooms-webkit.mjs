// WebKit mobile layout + a desktop Chrome peer. Only synthetic video.
// After building, point ROOMS_URL to a running preview or production.
import {chromium,webkit,devices} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const url=process.env.ROOMS_URL||'http://127.0.0.1:4174/'
const chrome=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
const safari=await webkit.launch()
try{
  const desktop=await chrome.newPage()
  const phone=await safari.newPage({...devices['iPhone 13']})
  for(const page of [phone,desktop]){
    page.setDefaultTimeout(28000)
    page.on('pageerror',err=>console.error(err.message))
    page.on('console',m=>{if(/Room connection/.test(m.text()))console.log(m.text())})
  }
  await phone.addInitScript(src=>{
    const image=new Image()
    image.src=src
    Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{
      await image.decode()
      const c=document.createElement('canvas')
      c.width=640;c.height=480
      const draw=()=>c.getContext('2d').drawImage(image,0,0,640,480)
      draw()
      const stream=c.captureStream(15)
      const interval=setInterval(()=>stream.active?draw():clearInterval(interval),66)
      return stream
    }}})
    // Simulate a frame arriving before the filter VM is ready.
    const post=Worker.prototype.postMessage
    Worker.prototype.postMessage=function(data,...args){
      post.call(this,data,...args)
      if(data?.type==='install')post.call(this,{type:'frame',faces:[],W:640,H:480,t:0})
    }
    // Force the old bitmap transfer path to fail.
    window.createImageBitmap=async()=>{throw Error('ImageBitmap unavailable')}
    CanvasRenderingContext2D.prototype.reset=undefined
  },'data:image/png;base64,'+readFileSync('qa/fixtures/solo.png').toString('base64'))
  await desktop.goto(url)
  await desktop.fill('#nickname','Desktop')
  const id=await desktop.inputValue('#room')
  await desktop.fill('#password','')
  await desktop.click('#cam')
  await desktop.waitForSelector('#cam[aria-pressed=true]')
  await desktop.click('#submit')
  await desktop.waitForSelector('#panel')
  await desktop.click('#invite')
  assert.match(await desktop.textContent('#share-pass'),/空欄/)
  await desktop.keyboard.press('Escape')
  await phone.goto(url+'#room='+id)
  await phone.fill('#nickname','Mobile')
  assert.equal(await phone.inputValue('#password'),'')
  await phone.click('#cam')
  await phone.waitForSelector('#camera[data-faces="1"]')
  assert.equal(await phone.locator('#camera').evaluate(el=>el.width),640)
  const localFrame=()=>phone.waitForFunction(()=>{
    const ctx=document.querySelector('#camera').getContext('2d')
    return ctx.getImageData(4,4,1,1).data[0]>80
  })
  await localFrame()
  console.log('WebKit camera and face detection before joining OK')
  await phone.click('#submit')
  await phone.waitForSelector('#panel')
  await localFrame()
  await phone.waitForFunction(()=>document.querySelector('.remote video')?.videoWidth>0)
  await desktop.waitForFunction(()=>{
    const video=document.querySelector('.remote video')
    if(!video?.videoWidth)return false
    const ctx=document.createElement('canvas').getContext('2d')
    ctx.drawImage(video,0,0)
    return ctx.getImageData(4,4,1,1).data[0]>80
  })
  console.log('After join: local video on WebKit and non-black video in Chrome OK')
  const editor=desktop.locator('.cm-content')
  await editor.click()
  await desktop.keyboard.press('ControlOrMeta+a')
  await desktop.keyboard.insertText('if(face){ctx.fillStyle="#00ff00";ctx.fillRect(0,0,W/2,H/2)}')
  await desktop.click('#run')
  for(const page of [phone,desktop]){
    await page.waitForFunction(local=>{
      const source=document.querySelector(local?'#camera':'.remote video')
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.drawImage(source,0,0,160,120)
      const [r,g,b]=ctx.getImageData(10,10,1,1).data
      // WebRTC codec conversion changes exact colour levels.
      return r<60&&g>160&&b<60&&ctx.getImageData(155,115,1,1).data[1]<150
    },page===phone)
  }
  console.log('Face-dependent drawing sent from mobile WebKit to desktop Chrome OK')
  // Mock only the generation endpoint. The real filter VM and peer connection
  // must keep the red draft private until the author publishes it.
  const png=await phone.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=16
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#ff0000'
    ctx.fillRect(0,0,16,16)
    return canvas.toDataURL()
  })
  const plans=[],reviews=[],draws=[]
  let artworks=0
  await phone.route('**/api/filter**',async route=>{
    const data=route.request().postDataJSON()
    const {step,slot}=data
    let json
    if(step==='plan'){
      plans.push(data)
      json={criteria:'red',view:'face',a:'left',b:'right',assetPrompt:'a red square'}
    }else if(step==='art'){
      artworks++
      json={png}
    }else if(step==='draw'){
      draws.push(data)
      json={name:'赤い窓',code:'ctx.sprite(W/4,H/4,W/2,H/2)'+(slot==='b'?';parts.blush()':'')}
    }else if(step==='compare'){
      reviews.push(data)
      json={action:'approve',pick:'a'}
    }else return route.abort()
    await route.fulfill({json})
  })
  await phone.click('#new')
  assert.equal(await phone.locator('#add input:visible,#add textarea:visible').count(),1)
  assert.equal(await phone.locator('#quality,#art-choice,#quick,#careful').count(),0)
  assert.equal(await phone.isVisible('#attach-art'),false)
  await phone.fill('#prompt','赤い窓を描く')
  await phone.click('#create-filter')
  await phone.waitForSelector('#draft:not([hidden])')
  assert.deepEqual(plans[0],{step:'plan',prompt:'赤い窓を描く',auto:true})
  assert.equal(artworks,1)
  assert.equal(draws.length,2)
  assert(draws.every(d=>d.reference?.startsWith('data:image/png;base64,')))
  assert.equal(reviews[0].items.length,2)
  for(const item of reviews[0].items){
    assert.match(item.image,/^data:image\/jpeg;base64,/)
    assert.match(item.detail,/^data:image\/jpeg;base64,/)
  }
  assert.equal(await phone.locator('#test-result > img').getAttribute('src')===reviews[0].items[0].image,true)
  assert.equal(await phone.isVisible('#newname'),false)
  assert.equal(await phone.inputValue('#newname'),'赤い窓')
  await phone.fill('#prompt','次の赤い窓')
  assert.equal(await phone.isVisible('#art-thumb'),false)
  await phone.click('#create-filter')
  await phone.waitForSelector('#draft:not([hidden])')
  assert.equal(artworks,2)
  assert.equal(plans[1].reference,undefined)
  await phone.waitForFunction(()=>document.querySelector('#preview').getContext('2d').getImageData(5,5,1,1).data[0]===255)
  assert.equal(await phone.evaluate(()=>document.querySelector('#camera').getContext('2d').getImageData(5,5,1,1).data[1]),255)
  assert.notEqual(await desktop.textContent('#filename'),'赤い窓')
  await phone.click('#source-edit summary')
  const red=await phone.inputValue('#source-code')
  await phone.fill('#source-code',red+'\nparts.catEars()')
  await phone.click('#create-filter')
  await phone.waitForSelector('#draft:not([hidden])')
  assert.equal(await phone.isVisible('#test-result'),false)
  assert.equal(reviews.length,2)
  assert.notEqual(await desktop.textContent('#filename'),'赤い窓')
  await phone.click('#create-filter')
  await desktop.waitForFunction(()=>document.querySelector('#filename').textContent==='赤い窓')
  await desktop.waitForFunction(()=>{
    const ctx=document.createElement('canvas').getContext('2d')
    ctx.drawImage(document.querySelector('.remote video'),0,0)
    const [r,g,b]=ctx.getImageData(5,5,1,1).data
    return r>180&&g<50&&b<50
  })
  console.log('Private prompt preview and explicit sharing from WebKit OK')
  await phone.click('#new')
  await phone.click('#switch-method')
  await phone.setInputFiles('#art-file','qa/fixtures/solo.png')
  await phone.waitForSelector('#art-thumb:not([hidden])')
  await phone.click('#switch-method')
  await phone.fill('#prompt','素材をそのまま使う')
  await phone.click('#create-filter')
  await phone.waitForSelector('#draft:not([hidden])')
  assert.equal(plans[2].auto,false)
  assert.match(plans[2].reference,/^data:image\/png;base64,/)
  assert.equal(artworks,2)
  await phone.click('#source-edit summary')
  await phone.fill('#source-code','ctx.sprite(W/2,H/2,W,H)')
  await phone.fill('#newname','画像を共有')
  await phone.click('#create-filter')
  await phone.waitForSelector('#draft:not([hidden])')
  await phone.click('#create-filter')
  await desktop.waitForFunction(()=>document.querySelector('#filename').textContent==='画像を共有')
  await desktop.waitForFunction(()=>{
    const c=document.querySelector('#camera').getContext('2d')
    const [r,g,b]=c.getImageData(5,5,1,1).data
    return r>80&&g>60&&b>50
  })
  assert.equal(reviews.length,3)
  console.log('Private attachment shared and painted on desktop via P2P')
  // An unavailable filter engine must not fall back to raw video silently.
  const block=route=>route.abort()
  await phone.route('**/assets/emscripten-module-*.wasm',block)
  await desktop.click('[data-id=glasses]')
  await phone.waitForSelector('#camera-issue:not([hidden]) #plain',{timeout:13000})
  const blank=await phone.locator('#camera').evaluate(el=>Array.from(el.getContext('2d').getImageData(5,5,1,1).data))
  assert.deepEqual(blank,[32,33,36,255])
  await phone.unroute('**/assets/emscripten-module-*.wasm',block)
  await phone.click('#camera-retry')
  await localFrame()
  console.log('Failure message, protected output, and in-room retry OK')
  await phone.click('#hangup')
  await desktop.click('#hangup')
} catch(err){
  for(const p of [...safari.contexts(),...chrome.contexts()].flatMap(c=>c.pages()))
    console.log(await p.evaluate(()=>['#info','#camera-issue','#toast','#count','#issue'].map(id=>document.querySelector(id)?.textContent)))
  throw err
} finally {await safari.close();await chrome.close()}
