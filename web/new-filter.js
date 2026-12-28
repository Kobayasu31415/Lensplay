import {checkedFilter} from './check-filter.js'

const template=`// パーツと自分の絵を重ねる例
if (!face) return

parts.catEars()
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
  const source=$('#source-code'),edit=$('#source-edit')
  const method=$('#switch-method'),error=$('#prompt-error')
  let studio,manual,copy,controller,ready,generated

  function reset() {
    controller?.abort()
    controller=null
    ready=false
    error.hidden=true
    $('#preview').width=0
    $('#test-result').open=false
    $('#test-result img').removeAttribute('src')
  }
  function update() {
    const waiting=controller&&!ready
    const writing=!manual&&!generated
    $('#describe').hidden=manual
    $('#disclosure').hidden=!!generated
    $('#draft').hidden=!ready
    $('#test-result').hidden=!generated
    $('#name-field').hidden=edit.hidden=writing
    $('#new-hint').hidden=!ready
    name.required=ready
    prompt.readOnly=source.readOnly=!!waiting
    method.hidden=copy||!!generated
    method.textContent=manual?'文章から作る':'コードで作る'
    submit.disabled=!!waiting||!(writing?prompt:source).value.trim()
    submit.textContent=ready?'全員に適用':writing?(waiting?'生成中…':'生成してプレビュー'):
      (waiting?'描画中…':'手元でプレビュー')
  }
  function showError(message) {
    reset()
    error.textContent=message
    error.hidden=false
    update()
  }
  dialog.onclose=()=>{reset();prompt.value=source.value='';studio=generated=null}
  prompt.oninput=()=>{reset();generated=null;update()}
  source.oninput=()=>{
    // A local edit invalidates the previous test sheet. Never send edits to AI.
    reset()
    manual=true
    generated=null
    update()
  }
  method.onclick=()=>{
    reset()
    manual=!manual
    edit.open=manual
    update()
    if(manual)name.select()
    else prompt.focus()
  }
  dialog.querySelector('form').onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled)return
    if(ready){
      if(!name.value.trim())return name.focus()
      dialog.close()
      publish(name.value.trim(),source.value)
      return
    }
    controller=new AbortController()
    const {signal}=controller
    update()
    prompt.blur()
    source.blur()
    try {
      if(!manual){
        const result=await checkedFilter(prompt.value.trim(),signal,text=>{submit.textContent=text})
        if(signal.aborted)return
        generated=result
        source.value=result.code
        name.value=result.name
        $('#test-result img').src=result.sheet
      }
      await studio.preview(source.value,$('#preview'),$('#preview-label'),signal,showError)
      if(signal.aborted)return
      ready=true
      edit.open=false
      update()
      submit.scrollIntoView({block:'nearest'})
    } catch(e) {
      if(!signal.aborted)showError(e.name==='TimeoutError'?'生成がタイムアウトしました':e.message)
    }
  }
  return (input,title,duplicate)=>{
    reset()
    studio=input
    generated=null
    copy=duplicate!==undefined
    manual=edit.open=copy
    name.value=title
    source.value=duplicate??template
    prompt.value=''
    update()
    dialog.showModal()
    if(manual)name.select()
  }
}
