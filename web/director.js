import {prepareSprite} from './sprite.js'
import {renderCheck,request} from './check-filter.js'

export const viewNames={blink:'まばたき',mouth:'口の開閉',smile:'笑顔',motion:'時間変化',
  head:'頭の拡大',eyes:'目元の拡大',face:'顔の拡大'}

export async function directFilter(prompt,signal,progress,{asset,auto=false}={}){
  const ask=body=>request('/studio',{prompt,...body},signal)
  progress('デザインを2案考えています…')
  const plan=await ask({step:'plan',auto,reference:asset})
  let artWarning=''
  if(!asset&&auto&&plan.assetPrompt){
    progress('透過素材を作成中…')
    try{
      const {png}=await ask({step:'art',description:plan.assetPrompt})
      asset=await prepareSprite(png)
    }catch(e){
      signal.throwIfAborted()
      artWarning='画像を生成できなかったため、コードのみで描画しました。'
    }
  }
  signal.throwIfAborted()
  const {criteria}=plan
  let {view}=plan
  progress('2案のコードを作成中…')
  const results=await Promise.allSettled(['a','b'].map(slot=>
    ask({step:'draw',slot,criteria,reference:asset,direction:plan[slot]})))
  signal.throwIfAborted()
  let drafts=results.filter(r=>r.status==='fulfilled').map(r=>r.value)
  if(!drafts.length)throw results[0].reason
  const seen=new Set(drafts.map(d=>d.code))
  let best,feedback
  const finish=d=>({asset,artWarning,name:d.name,code:d.code,sheet:d.test.image,detail:d.test.detail,view:d.view})
  for(let round=0;round<=3;round++){
    signal.throwIfAborted()
    for(const [i,draft] of drafts.entries()){
      if(draft.view===view)continue
      progress(viewNames[view]+'を描画中（'+(i+1)+'/'+drafts.length+'）')
      draft.test=await renderCheck(draft.code,signal,view,asset)
      draft.view=view
    }
    if(round===3&&drafts.every(d=>d.test.failure))break
    progress(round?'仕上がりを再確認中（'+round+'/3）':'仕上がりを比較中…')
    const items=drafts.map(({code,test})=>({code,...test}))
    let result
    try{
      result=await ask({step:'compare',criteria,feedback,round,view,items,reference:asset})
    }catch(error){
      signal.throwIfAborted()
      if(best)return best
      throw error
    }
    signal.throwIfAborted()
    feedback=result.evidence
    const pick=drafts[result.pick==='b'?1:0]
    if(result.action==='approve'&&pick.test.image)return finish(pick)
    if(result.action==='reject')break
    if(result.usable&&pick.test.image)best=finish(pick)
    if(result.action==='inspect'){
      if(view===result.view)break
      view=result.view
      continue
    }
    if(!result.code||seen.has(result.code))break
    seen.add(result.code)
    // Keep the chosen draft next to the replacement, never ship an unseen edit.
    drafts=[pick,{name:pick.name,code:result.code}]
    view=result.view
  }
  if(best)return best
  throw Error('仕上がりを確認できませんでした。'+(feedback||'別の表現でお試しください。'))
}
