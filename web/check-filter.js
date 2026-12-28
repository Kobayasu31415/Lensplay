import {inspect} from './inspect.js'
import {topology} from '../src/tracking.js'
import {Effect,W,H,buffer} from './effect.js'
import {fixture,loadPortrait} from './test-face.js'
import {paint} from './paint.js'

const poses=[
  {t:.2,zoom:1.34},
  {t:1.1,zoom:1.23,angle:-.24,x:-.095,blink:1},
  {t:2.3,zoom:1.55,angle:.22,x:.1,smile:1,jaw:.85}
]

function difference(before,after,face) {
  const c=Math.cos(face.angle)*100/face.width,s=Math.sin(face.angle)*100/face.width
  let changed=0,left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  const edges=new Set()
  for(let i=0;i<before.length;i+=4) {
    if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])<=24)continue
    changed++
    const x=(i/4)%W,y=Math.floor(i/(4*W))
    if(x===0)edges.add('left')
    if(x===W-1)edges.add('right')
    if(y===0)edges.add('top')
    if(y===H-1)edges.add('bottom')
    const dx=x-face.eyes.x,dy=y-face.eyes.y
    const u=dx*c+dy*s,v=dy*c-dx*s
    left=Math.min(left,u);right=Math.max(right,u)
    top=Math.min(top,v);bottom=Math.max(bottom,v)
  }
  return {changed,bounds:changed?[left,top,right,bottom].map(Math.round):null,edges:[...edges]}
}

// No Studio, camera, room, or live preview references enter this renderer.
// Only the dedicated fixture sheet is ever encoded for the vision request.
export async function renderCheck(code,signal,view,asset) {
  const photo=await loadPortrait()
  signal.throwIfAborted()
  const input=buffer(),output=buffer()
  const src=input.getContext('2d',{willReadFrequently:true})
  const dst=output.getContext('2d',{willReadFrequently:true})
  const sheet=document.createElement('canvas')
  sheet.width=896;sheet.height=672
  const grid=sheet.getContext('2d')
  let rejectFrame
  let spriteUsed=false
  const fx=new Effect(code,message=>rejectFrame?.(Error(message)),asset)
  const cancel=()=>{fx.close();rejectFrame?.(signal.reason)}
  signal.addEventListener('abort',cancel,{once:true})
  const draw=(faces,t)=>new Promise((resolve,reject)=>{
    rejectFrame=reject
    fx.present=(source,points,json)=>{
      if(asset&&json.includes('["sprite",'))spriteUsed=true
      paint(dst,source,points,topology,json,fx.sprite)
      resolve()
    }
    fx.submit(input,faces,0,t)
  })
  try {
    await fx.ready
    const changes=[],metrics=[]
    for(const [i,pose] of poses.entries()){
      const test=fixture(W,H,pose)
      test.draw(src,photo)
      if(i===0)grid.drawImage(input,0,0,448,336)
      await draw([test.face],pose.t)
      const before=src.getImageData(0,0,W,H).data
      const {changed,...info}=difference(before,dst.getImageData(0,0,W,H).data,test.face)
      changes.push(changed)
      metrics.push(info)
      grid.drawImage(output,i===1?0:448,i===0?0:336,448,336)
    }
    await draw([],3)
    if(view){
      const test=fixture(W,H,poses[0])
      test.draw(src,photo)
      const detail=await inspect(view,{draw,output,face:test.face,signal})
      if(asset&&!spriteUsed)return {failure:'The supplied sprite never appeared. Use ctx.sprite(centerX,centerY,width).'}
      return {image:sheet.toDataURL('image/jpeg',.91),metrics,detail}
    }
    if(Math.max(...changes)<16)return {failure:'No visible effect in neutral, blink, or smile/open-mouth tests.'}
    return {image:sheet.toDataURL('image/jpeg',.91),changes,metrics}
  } catch(e) {
    signal.throwIfAborted()
    return {failure:e.message.slice(0,200)}
  } finally {
    signal.removeEventListener('abort',cancel)
    fx.close()
  }
}

export async function request(path,body,signal) {
  const response=await fetch('./api/filter'+path,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    signal:AbortSignal.any([signal,AbortSignal.timeout(path==='/studio'?150000:60000)])
  })
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('この環境では文章からの生成は利用できません')
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'生成に失敗しました')
  return result
}

// Keep an earlier usable render while the model tries a targeted improvement.
// Only an explicitly usable candidate can be recovered after a failed edit.
export async function checkedFilter(prompt,signal,progress) {
  let candidate=await request('',{prompt},signal)
  let best,feedback
  const attempted=new Set()
  for(let round=0;round<=2;round++){
    signal.throwIfAborted()
    if(attempted.has(candidate.code))break
    attempted.add(candidate.code)
    const final=round===2
    progress(round?'修正版を描画中（'+round+'/2）':'テスト画像に描画中…')
    const check=await renderCheck(candidate.code,signal)
    if(check.failure&&(final||best))break
    progress(check.failure?'描画エラーを修正中…':best?'前の案と比較中…':final?'仕上がりを確認中…':'見た目を確認・調整中…')
    let review
    try {
      review=await request('/review',{prompt,code:candidate.code,round,final,feedback,previous:best?.sheet,...check},signal)
    } catch(e) {
      signal.throwIfAborted()
      if(best)break
      throw e
    }
    signal.throwIfAborted()
    if(review.usePrevious)break
    const current={...candidate,sheet:check.image}
    if(check.image&&review.approved===true)return current
    if(check.image&&review.usable===true)best=current
    if(final||!review.code)break
    feedback=review.feedback
    candidate={name:candidate.name,code:review.code}
  }
  if(best)return best
  throw Error('テストで仕上がりを確認できませんでした。形や位置を具体的にしてもう一度お試しください。')
}
