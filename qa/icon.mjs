import {chromium} from 'playwright-core'
import {readFileSync, mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const icon=readFileSync('public/mark.svg','utf8')
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1024,height:1024}})
await page.setContent(`<style>body{margin:0;display:grid;place-items:center;width:100vw;height:100vh}
main{width:80vw;height:80vw;border-radius:23%;background:linear-gradient(150deg,#2b3133,#101014 65%);box-shadow:inset 0 6px 5px #ffffff2b,inset 0 -5px 5px #0002,0 14px 24px #0003;display:grid;place-items:center}
svg{width:63vw;height:63vw;filter:drop-shadow(0px 3px 4px #0005)}</style><main>${icon}</main>`)
mkdirSync('../Lensplay.iconset',{recursive:true})
const original='../Lensplay.iconset/icon_512x512@2x.png'
await page.screenshot({path:original,omitBackground:true})
for(const size of [16,32,128,256,512])for (const density of [1,2]) {
  const output='../Lensplay.iconset/icon_'+size+'x'+size+(density===1?'':'@2x')+'.png'
  if(output!==original)execFileSync('sips',['-Z',String(size*density),original,'--out',output])
}
execFileSync('iconutil',['-c','icns','../Lensplay.iconset','-o','desktop/Lensplay.icns'])
await browser.close()
