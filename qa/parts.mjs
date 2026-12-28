// Offline. The rendering engine, command validator and photo are real. Only
// generation and review responses are canned, including a regressing revision.
import {createServer} from 'vite'
import {webkit,devices} from 'playwright-core'
import assert from 'node:assert/strict'

const server=await createServer({configFile:'web/vite.config.js',server:{port:5197}})
await server.listen()
const browser=await webkit.launch()
try {
  const page=await browser.newPage({...devices['iPhone 13']})
  await page.goto(server.resolvedUrls.local[0])
  const render=code=>page.evaluate(async code=>{
    const {renderCheck}=await import('/check-filter.js')
    return renderCheck(code,new AbortController().signal)
  },code)
  const cat='parts.catEars();parts.blush();parts.whiskers();parts.catNose()'
  const custom='onFace("nose",()=>{ctx.fillStyle="#ff0044";ctx.fillRect(-8,-8,16,16)})'
  for(const code of [
    cat,custom,cat+';'+custom,
    'parts.glasses({round:true});parts.bunnyEars();parts.heart({anchor:"mouth"})',
    'parts.halo();parts.sparkle();parts.catEars({inner:"#aaffdd",fur:"#f67a18"})',
    'parts.star({anchor:"leftEye",y:-18});parts.crown();parts.glasses()',
    'onFace("forehead",()=>{ctx.beginPath();ctx.arc(0,0,15,0,7,false);ctx.ellipse(0,0,10,8,0,0,-7,true);ctx.fill("evenodd")})',
    'onFace("nose",()=>{ctx.beginPath();ctx.roundRect(-12,-5,24,10,[1,4]);ctx.clip("nonzero");ctx.fill(new Path2D("M-12 -5H12V5H-12Z"),"evenodd")})',
    'const parts=1;'+custom
  ]){
    const {changes,metrics,failure}=await render(code)
    assert(!failure,failure)
    assert(changes.every(n=>n>50))
    assert(metrics.every(m=>m.bounds.length===4))
    if(code===cat)assert(metrics.every(m=>!m.edges.length))
  }
  assert.match((await render('ctx.arc(false,0,10,0,6);ctx.fill()')).failure,/ctx\.arc/)
  assert((await render('ctx.fill("invalid")')).failure)
  assert((await render('return')).failure)
  assert((await render('parts.notAPart()')).failure)
  console.log('WebKit rendered 11 parts, custom-only and mixed JS, legacy variable, no-face and pose checks')
  let replies=[],candidate,seen
  await page.route('**/api/filter',route=>route.fulfill({json:{name:'テスト',code:candidate}}))
  await page.route('**/api/filter/review',async route=>{
    seen.push(route.request().postDataJSON())
    await route.fulfill({json:replies.shift()??{error:'unexpected review'}})
  })
  async function run(code,...reviews) {
    seen=[]
    replies=reviews
    candidate=code
    return page.evaluate(async()=>{
      const {checkedFilter}=await import('/check-filter.js')
      return checkedFilter('テスト',new AbortController().signal,()=>{})
    })
  }
  const better=await run(cat,{usable:true,code:custom,feedback:'adjust'},{usePrevious:true})
  assert.equal(better.code,cat)
  assert.equal(better.sheet===seen[0].image,true)
  assert.equal(seen[1].previous===seen[0].image,true)
  assert.equal(seen[1].feedback,'adjust')
  assert.equal((await run(cat,{usable:true,code:'bad('})).code,cat)
  assert.equal(seen.length,1)
  const result=await run('bad(',{code:custom},{code:cat},{approved:true})
  assert.equal(result.code,cat)
  assert(seen[0].failure&&!seen[0].image)
  assert.deepEqual(seen.map(r=>r.round),[0,1,2])
  assert.deepEqual(seen.map(r=>r.final),[false,false,true])
  await assert.rejects(run(cat,{code:custom},{code:cat}))
  assert.equal(seen.length,2)
  console.log('Earlier usable result preserved, failures repaired twice, unapproved and duplicate drafts stopped')
  const moving='if(!face)return; if(face.blinkLeft&&!state.start)state.start=t; const age=t-state.start; if(age>=0&&age<.8)ctx.fillRect(face.eyes.x,face.eyes.y+age*240,30,30)'
  const stuck=moving.replace('age*240','age*0')
  const actions=[]
  await page.route('**/api/filter/studio',async route=>{
    const {step,items,view,slot,round}=route.request().postDataJSON()
    actions.push({step,items,view})
    const json=step==='plan'?{a:'left',b:'right',criteria:'fall',view:'blink'}:
      step==='draw'?{name:slot,code:slot==='a'?stuck:moving}:[
        {action:'inspect',pick:'b',view:'eyes'},
        {action:'revise',pick:'b',code:custom,view:'blink'},
        {action:'approve',pick:'a'}
      ][round]
    await route.fulfill({json})
  })
  const answer=await page.evaluate(async()=>{
    const {directFilter}=await import('/director.js')
    return directFilter('test',new AbortController().signal,()=>{})
  })
  const [a,b]=actions[3].items
  assert(a.image&&a.image===b.image)
  assert(a.detail&&b.detail&&a.detail!==b.detail)
  assert.equal(answer.code,moving)
  assert.equal(answer.detail===b.detail,true)
  assert.deepEqual(actions.slice(3).map(m=>m.view),['blink','eyes','blink'])
  const sprite=await page.evaluate(async()=>{
    const {prepareSprite,validSprite}=await import('/sprite.js')
    const {renderCheck}=await import('/check-filter.js')
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#00ff00'
    ctx.fillRect(20,20,40,40)
    const png=await prepareSprite(canvas.toDataURL())
    if(!validSprite(png)||validSprite('https://example.org'))throw Error('expected a local PNG')
    const draw='parts.fall({size:20},()=>ctx.sprite(0,0,100))'
    const result=await renderCheck(draw,new AbortController().signal,'blink',png)
    if(result.failure)throw Error(result.failure)
    const img=new Image()
    img.src=result.detail
    await img.decode()
    canvas.width=896
    canvas.height=672
    ctx.drawImage(img,0,0)
    return Array.from({length:6},(_,i)=>{
      const data=ctx.getImageData(Math.floor(i%3*896/3),i<3?0:336,297,336).data
      let n=0,y=0
      for(let j=0;j<data.length;j+=4)if(data[j+1]>210&&data[j]<50&&data[j+2]<50){n++;y+=Math.floor(j/4/297)}
      return n?Math.round(y/n):-1
    })
  })
  assert(sprite[0]===-1&&sprite[1]>0&&sprite[2]>sprite[1]&&sprite[3]>sprite[2]&&sprite[4]>sprite[3],sprite.join())
  console.log('Uploaded sprite falls after blink release',sprite)
  console.log('Studio distinguished moving vs stuck at identical pose renders and compared edits')
}finally{await browser.close();await server.close()}
