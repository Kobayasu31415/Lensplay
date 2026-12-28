// Run once when changing the bundled synthetic portrait. No camera is used.
import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {createServer} from 'vite'
import {readFileSync,writeFileSync} from 'node:fs'

const server=await createServer({configFile:'web/vite.config.js',server:{port:5196,open:false}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})
try {
  const p=await browser.newPage()
  await p.goto(server.resolvedUrls.local[0])
  const data=await p.evaluate(async ({src,path})=>{
    const {createTracker}=await import(path)
    const image=new Image()
    image.src=src
    await image.decode()
    const canvas=document.createElement('canvas')
    const w=canvas.width=800,h=canvas.height=600
    const k=Math.max(w/image.width,h/image.height)
    canvas.getContext('2d').drawImage(image,(w-k*image.width)/2,(h-k*image.height)/2,k*image.width,k*image.height)
    const tracker=await createTracker()
    const [face]=tracker.detect(canvas,1,w,h)
    tracker.close()
    return {photo:canvas.toDataURL('image/jpeg',.9),points:face.points.map(({x,y,z})=>[x/w,y/h,z/w].map(v=>Math.round(v*1e5)/1e5))}
  },{path:'/@fs/'+resolve('src/tracking.js'),src:'data:image/png;base64,'+readFileSync('qa/fixtures/solo.png').toString('base64')})
  if(data.points.length!==478)throw Error('Missing face landmarks')
  writeFileSync('web/test-face.jpg',Buffer.from(data.photo.split(',')[1],'base64'))
  writeFileSync('web/test-face.json',JSON.stringify(data.points)+'\n')
}finally{await browser.close();await server.close()}
