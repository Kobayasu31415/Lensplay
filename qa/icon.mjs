// Package the transparent half-rendered face as a macOS icon and a small toolbar asset.
import {chromium} from 'playwright-core'
import {readFileSync, mkdirSync, copyFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const mark=readFileSync('desktop/mark.png').toString('base64')
const folder='../Lensplay.iconset'
mkdirSync(folder,{recursive:true})
const original=folder+'/icon_512x512@2x.png'
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage({viewport:{width:1024,height:1024}})
  await page.setContent(`<style>
    body{margin:0;display:grid;place-items:center;width:100vw;height:100vh}
    main{width:824px;height:824px;border-radius:28.5%;corner-shape:superellipse(1.45);
      background:linear-gradient(165deg,#272b36,#0e1118 90%);
      box-shadow:inset 0 0 0 3px #ffffff1a,inset 0 4px 6px #ffffff22,inset 0 -7px 9px #00000014,0 12px 20px #05081140;
      display:grid;place-items:center}
    img{width:784px;display:block}
  </style><main><img src="data:image/png;base64,${mark}"></main>`)
  await page.locator('img').evaluate(img=>img.decode())
  await page.screenshot({path:original,omitBackground:true})
} finally { await browser.close() }
for(const size of [16,32,128,256,512])for (const density of [1,2]) {
  const output=folder+'/icon_'+size+'x'+size+(density===1?'':'@2x')+'.png'
  if(output!==original)execFileSync('sips',['-Z',String(size*density),original,'--out',output])
}
execFileSync('iconutil',['-c','icns',folder,'-o','desktop/Lensplay.icns'])
copyFileSync(folder+'/icon_128x128.png','public/icon.png')
