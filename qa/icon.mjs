// Render the vector sources in desktop/icon as a macOS icon and a small toolbar asset.
// 16px and 32px have their own drawings; shrinking the main one blurs the eyes and mouth.
import {chromium} from 'playwright-core'
import {readFileSync, mkdirSync, copyFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const read=name=>readFileSync('desktop/icon/'+name+'.svg').toString('base64')
const drawings={16:read('icon-16'),32:read('icon-32')}
const main=read('icon')
const folder='../Lensplay.iconset'
mkdirSync(folder,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage({viewport:{width:1024,height:1024}})
  for(const size of [16,32,128,256,512])for(const density of [1,2]) {
    const px=size*density
    await page.setViewportSize({width:px,height:px})
    await page.setContent(`<style>body{margin:0}img{width:${px}px;height:${px}px;display:block}</style>
      <img src="data:image/svg+xml;base64,${drawings[px]??main}">`)
    await page.locator('img').evaluate(img=>img.decode())
    await page.screenshot({path:folder+'/icon_'+size+'x'+size+(density===1?'':'@2x')+'.png',omitBackground:true})
  }
} finally { await browser.close() }
execFileSync('iconutil',['-c','icns',folder,'-o','desktop/Lensplay.icns'])
copyFileSync(folder+'/icon_128x128.png','public/icon.png')
