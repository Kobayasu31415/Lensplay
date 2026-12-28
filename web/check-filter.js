import {topology} from '../src/tracking.js'
import {Effect,W,H,buffer} from './effect.js'
import {fixture,loadPortrait} from './test-face.js'
import {paint} from './paint.js'

const poses=[
  {t:.2,zoom:1.34},
  {t:1.1,zoom:1.23,angle:-.24,x:-.095,blink:1},
  {t:2.3,zoom:1.55,angle:.22,x:.1,smile:1,jaw:.85}
]

function difference(before,after) {
  let changed=0
  for(let i=0;i<before.length;i+=4) {
    if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])>24)changed++
  }
  return changed
}

// No Studio, camera, room, or live preview references enter this renderer.
// Only the dedicated fixture sheet is ever encoded for the vision request.
export async function renderCheck(code,signal) {
  const photo=await loadPortrait()
  signal.throwIfAborted()
  const input=buffer(),output=buffer()
  const src=input.getContext('2d',{willReadFrequently:true})
  const dst=output.getContext('2d',{willReadFrequently:true})
  const sheet=document.createElement('canvas')
  sheet.width=896;sheet.height=672
  const grid=sheet.getContext('2d')
  let rejectFrame
  const fx=new Effect(code,message=>rejectFrame?.(Error(message)))
  const cancel=()=>{fx.close();rejectFrame?.(signal.reason)}
  signal.addEventListener('abort',cancel,{once:true})
  const draw=(faces,t)=>new Promise((resolve,reject)=>{
    rejectFrame=reject
    fx.present=(source,points,json)=>{
      paint(dst,source,points,topology,json)
      resolve()
    }
    fx.submit(input,faces,0,t)
  })
  try {
    await fx.ready
    const changes=[]
    for(const [i,pose] of poses.entries()){
      const test=fixture(W,H,pose)
      test.draw(src,photo)
      if(i===0)grid.drawImage(input,0,0,448,336)
      await draw([test.face],pose.t)
      const before=src.getImageData(0,0,W,H).data
      changes.push(difference(before,dst.getImageData(0,0,W,H).data))
      grid.drawImage(output,i===1?0:448,i===0?0:336,448,336)
    }
    await draw([],3)
    if(Math.max(...changes)<16)return {failure:'No visible effect in neutral, blink, or smile/open-mouth tests.'}
    return {image:sheet.toDataURL('image/jpeg',.91),changes}
  } catch(e) {
    signal.throwIfAborted()
    return {failure:e.message.slice(0,200)}
  } finally {
    signal.removeEventListener('abort',cancel)
    fx.close()
  }
}

async function request(path,body,signal) {
  const response=await fetch('./api/filter'+path,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])
  })
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('この環境では文章からの生成は利用できません')
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'生成に失敗しました')
  return result
}

export async function checkedFilter(prompt,signal,progress) {
  let candidate=await request('',{prompt},signal)
  for(const final of [false,true]){
    signal.throwIfAborted()
    progress(final?'修正版をテスト描画中…':'テスト画像に描画中…')
    const check=await renderCheck(candidate.code,signal)
    if(final&&check.failure)break
    progress(final?'修正版の見た目を確認中…':check.failure?'描画エラーを修正中…':'見た目を確認・調整中…')
    const review=await request('/review',{prompt,code:candidate.code,final,...check},signal)
    if(review.approved===true&&check.image)return {...candidate,sheet:check.image}
    if(final||!review.code)break
    candidate={name:candidate.name,code:review.code}
  }
  throw Error('テストで仕上がりを確認できませんでした。形や位置を具体的にしてもう一度お試しください。')
}
