import {prepareSprite} from './sprite.js'
import {directFilter,viewNames} from './director.js'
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

  let careful=false,asset,reading=false,selection=0
  const file=$('#art-file'),thumb=$('#art-thumb')
  const spriteExample='onFace("eyes", () => ctx.sprite(0, -88, 40))'
  function setImage(value){
    asset=value
    thumb.hidden=!value
    if(value)thumb.src=value
    else thumb.removeAttribute('src')
  }
  $('#attach-art').onclick=()=>file.click()
  file.onchange=async()=>{
    const chosen=file.files[0]
    file.value=''
    if(!chosen)return
    const key=++selection
    reading=true
    reset()
    update()
    try{
      const png=await prepareSprite(chosen)
      if(selection!==key)return
      setImage(png)
      chooseMode(true)
      if(source.value===template)source.value=spriteExample
    }catch(e){if(selection===key)showError(e.message)}
    finally{if(selection===key){reading=false;update()}}
  }
  $('#remove-art').onclick=()=>{
    reset()
    setImage(null)
    if(source.value===spriteExample)source.value=template
    update()
  }
  function chooseMode(value){
    careful=value
    $('#art-choice').hidden=!careful||!!asset||!!generated
    $('#quick').setAttribute('aria-pressed',String(!value))
    $('#careful').setAttribute('aria-pressed',String(value))
    $('#quality-note').textContent=value?'GPT-5.4 が2案を描いて比較します。数分かかることがあります。':'GPT-5.4 mini で1案をすばやく作ります。'
  }
  $('#quick').onclick=()=>chooseMode(false)
  $('#careful').onclick=()=>chooseMode(true)
  function reset() {
    controller?.abort()
    controller=null
    ready=false
    error.hidden=true
    $('#preview').width=0
    $('#inspection').hidden=true
    $('#inspection img').removeAttribute('src')
    $('#test-result').open=false
    $('#test-result img').removeAttribute('src')
  }
  function update() {
    const waiting=reading||controller&&!ready
    const writing=!manual&&!generated
    $('#describe').hidden=manual
    $('#art-choice').hidden=!careful||!!asset||!!generated
    $('#auto-art').disabled=!!waiting
    $('#attach-art').hidden=!!generated
    $('#attach-art').textContent=asset?'画像を変更':'画像を追加'
    $('#attach-art').disabled=$('#remove-art').disabled=!!waiting
    $('#remove-art').hidden=!asset||!!generated
    $('#art-note').hidden=!asset&&!generated?.artWarning
    $('#art-note').textContent=generated?.artWarning||(manual?'ctx.sprite(x, y, 幅) で描画。全員に適用すると素材も共有します。':'画像を使う場合は「こだわり」で生成します。全員に適用すると素材も共有します。')
    $('#quality').hidden=$('#quality-note').hidden=!!generated
    $('#careful').disabled=!!waiting
    $('#quick').disabled=!!waiting||!!asset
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
  dialog.onclose=()=>{selection++;reading=false;setImage(null);reset();prompt.value=source.value='';studio=generated=null}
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
      publish(name.value.trim(),source.value,asset)
      return
    }
    controller=new AbortController()
    const {signal}=controller
    update()
    prompt.blur()
    source.blur()
    try {
      if(!manual){
        const generate=careful?directFilter:checkedFilter
        const result=await generate(prompt.value.trim(),signal,text=>{submit.textContent=text},{asset,auto:$('#auto-art').checked})
        if(signal.aborted)return
        generated=result
        if(result.asset)setImage(result.asset)
        source.value=result.code
        name.value=result.name
        $('#test-result img').src=result.sheet
        if(result.detail){
          $('#inspection').hidden=false
          $('#inspection img').src=result.detail
          $('#inspection small').textContent=viewNames[result.view]+(['blink','motion','mouth','smile'].includes(result.view)?'のテスト（左上から順に6コマ）':'')
        }
      }
      await studio.preview(source.value,$('#preview'),$('#preview-label'),signal,showError,asset)
      if(signal.aborted)return
      ready=true
      edit.open=false
      update()
      submit.scrollIntoView({block:'nearest'})
    } catch(e) {
      if(!signal.aborted)showError(e.name==='TimeoutError'?'生成がタイムアウトしました':e.message)
    }
  }
  return (input,title,duplicate,existing)=>{
    reset()
    setImage(existing)
    chooseMode(!!existing)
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
