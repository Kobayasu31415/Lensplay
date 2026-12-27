// Optional upgrade test: OLD_APP and TEST_APP point to 1.0 and 1.1 executables.
import { _electron as electron } from 'playwright-core'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const profile=fs.mkdtempSync(path.resolve('../upgrade-'))
const run=async (executablePath,task)=>{
  const app=await electron.launch({executablePath,args:['--user-data-dir='+profile,'--use-fake-device-for-media-stream','--no-first-run']})
  try {
    const win=await app.firstWindow({timeout:10000})
    await win.waitForFunction(()=>document.querySelector('#status')?.textContent==='適用中')
    await task(win)
  }finally{await app.close()}
}
const testProgram='// ユーザー作成フィルターの移行テスト\nif(face) mesh("#abdef0")'
const get=win=>win.evaluate(()=>JSON.parse(localStorage.getItem('lensplay.studio.v1')))
let old
await run(process.env.OLD_APP, async win=>{
  await win.keyboard.press('Meta+n')
  await win.keyboard.press('Meta+l')
  await win.keyboard.insertText(testProgram)
  await win.keyboard.press('Meta+Enter')
  await win.waitForFunction(()=>document.querySelector('#status').textContent==='適用中')
  old=await get(win)
  assert.equal(old.items.find(i=>i.id===old.selected).applied,testProgram)
})
await run(process.env.TEST_APP,async win=>{
  await win.waitForFunction(()=>document.querySelectorAll('#people button').length===2)
  const now=await get(win)
  assert.equal(now.selected,old.selected)
  assert.equal(now.items.length,old.items.length)
  assert.equal(now.items.find(i=>i.id===old.selected).draft,testProgram)
  assert.equal(now.items.find(i=>i.id===old.selected).applied,testProgram)
  assert(now.items.find(i=>i.id==='mesh').draft.includes('isFirst'))
  console.log('1.0 → 1.1 local filters, selected program, original preset migration OK')
})
