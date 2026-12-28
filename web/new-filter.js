const template=`// 鼻先を追いかける丸
if (!face) return

onFace("nose", () => {
  ctx.fillStyle = "#ff6346"
  ctx.beginPath()
  ctx.arc(0, 0, 7 + Math.sin(t * 3), 0, 7)
  ctx.fill()
})`

export function newFilterDialog(publish) {
  const dialog=document.querySelector('#add')
  const $=selector=>dialog.querySelector(selector)
  const prompt=$('#prompt'),name=$('#newname'),submit=$('#create-filter')
  const method=$('#switch-method'),error=$('#prompt-error')
  let studio,manual,copy,defaultName,generated,controller

  function reset() {
    controller?.abort()
    controller=null
    generated=null
    error.hidden=true
    $('#preview').width=0
  }
  function update() {
    const waiting=controller&&!generated
    const writing=!manual&&!generated
    $('#describe').hidden=manual
    $('#disclosure').hidden=!!generated
    $('#draft').hidden=!generated
    $('#name-field').hidden=$('#new-hint').hidden=writing
    name.required=!writing
    prompt.readOnly=!!waiting
    method.hidden=copy!==undefined
    method.textContent=manual?'文章から作る':'コードで作る'
    submit.disabled=!!waiting||(writing&&!prompt.value.trim())
    submit.textContent=waiting?'生成中…':writing?'生成してプレビュー':generated?'全員に適用':'作成して切り替える'
  }
  function showError(message) {
    reset()
    error.textContent=message
    error.hidden=false
    update()
  }
  dialog.onclose=()=>{reset();prompt.value='';studio=null;copy=undefined}
  prompt.oninput=()=>{reset();update()}
  method.onclick=()=>{
    reset()
    manual=!manual
    name.value=defaultName
    update()
    if(manual)name.select()
    else prompt.focus()
  }
  dialog.querySelector('form').onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled)return
    if(manual||generated){
      if(!name.value.trim())return name.focus()
      const code=generated?.code??copy??template
      dialog.close()
      publish(name.value.trim(),code)
      return
    }
    controller=new AbortController()
    const {signal}=controller
    update()
    prompt.blur()
    try {
      const response=await fetch('./api/filter',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({prompt:prompt.value.trim()}),signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])})
      if(!response.headers.get('content-type')?.includes('application/json'))throw Error('この環境では文章からの生成は利用できません')
      const result=await response.json()
      if(!response.ok)throw Error(result.error||'生成に失敗しました')
      if(signal.aborted)return
      await studio.preview(result.code,$('#preview'),$('#preview-label'),signal,showError)
      if(signal.aborted)return
      name.value=result.name
      generated=result
      update()
      submit.scrollIntoView({block:'nearest'})
    } catch(e) {
      if(!signal.aborted)showError(e.name==='TimeoutError'?'生成がタイムアウトしました':e.message)
    }
  }
  return (source,title,duplicate)=>{
    reset()
    studio=source
    copy=duplicate
    manual=copy!==undefined
    defaultName=name.value=title
    prompt.value=''
    update()
    dialog.showModal()
    if(manual)name.select()
  }
}
