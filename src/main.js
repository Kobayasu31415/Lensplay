import {addInspector} from "./inspector.js"
import './style.css'
import { setIcons, icon, sticker } from './art.js'
import { Camera } from './camera.js'
import { Renderer } from './renderer.js'
import { makeEditor } from './editor.js'
import {People} from './people.js'
import { presets, originalPrograms } from './presets.js'
import { bindGuide } from './guide.js'

const $ = selector => document.querySelector(selector)
const bridge = window.lensplay
const storeKey='lensplay.studio.v1'
setIcons()

document.body.classList.toggle('desktop',!!bridge)
$('#pin').hidden=!bridge
const template = `// 鼻先を追いかける光
onFace("nose", () => {
  const radius = 5 + Math.sin(t * 3)
  ctx.fillStyle = "#c2fa73"
  ctx.shadowColor = ctx.fillStyle
  ctx.shadowBlur = 16
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fill()
})`
let saved
try { saved = JSON.parse(localStorage.getItem(storeKey)) } catch {}
const defaults = presets.map(({id,name,code})=>({id,name,draft:code,applied:code}))
const items = Array.isArray(saved?.items) && defaults.every(p=>saved.items.some(i=>i.id===p.id)) ? saved.items : defaults
for(const item of items){
  const original=originalPrograms[item.id]
  if(!original)continue
  const current=presets.find(p=>p.id===item.id)
  if(item.draft===original)item.draft=current.code
  if(item.applied===original)item.applied=current.code
}
let selected=items.find(i=>i.id===saved?.selected)||items[0]
let live = saved?.live ?? true
let edited, toastTimer, errorLine
const cards=$('#cards')
const renderer=new Renderer($('#preview'),feedback)
const editor=makeEditor($('#editor'),changed,(line,col)=>$('#cursor').textContent='行 '+line+'　列 '+col,run)
const people=new People(items,selected.id,focusItem,toggleNone,toast)
const camera=new Camera(renderer,{
  onFaces:(faces,tracks)=>people.update(faces,tracks),
  onChangeSource:source=>{
    clearTimeout(edited)
    renderer.clear()
    people.reset(selected.id, source==='pair'?secondDemoFilter():null)
    highlight()
    apply(selected.applied)
  },
})
camera.selectPerson=id=>people.pick(id)
function secondDemoFilter() {
  const id=selected.id==='glasses'?'cat':'glasses'
  // Don't auto-run a second custom program from a previous version.
  return items.find(i=>i.id===id)?.applied===presets.find(p=>p.id===id)?.code ? id : null
}
function apply(code) {
  renderer.compile(code,people.scene(selected.id,code))
}
function toggleNone() {
  clearTimeout(edited)
  people.assign(people.current===null?selected.id:null)
  setEnabled(true)
  apply(selected.applied)
  highlight()
}
function focusItem(item) {
  clearTimeout(edited)
  link.stop()
  if(item && item!==selected) {
    selected=item
    editor.set(item.draft)
    save()
  }
  refresh()
  highlight()
}
function personalCopy(){
  if (!people.target || !people.tracks.some(t=>t.id!==people.target && people.keyFor(t.id)===selected.id))return
  let n=1
  const title=selected.name+' #'+people.target
  let name=title
  while(items.some(i=>i.name===name)) name=title+' ('+(++n)+')'
  selected={...selected,id:crypto.randomUUID(),name}
  items.push(selected)
  people.assign(selected.id)
  makeCards()
  highlight()
  toast('ほかの人の効果を残すため「'+name+'」に複製しました')
}
addInspector(camera,toast)
const link = {
  path: null,
  async start() {
    const path = await bridge.startLink(editor.value)
    if (!path) return
    this.path = path
    live=true
    $('#live').setAttribute('aria-checked',true)
    $('#skyLink').classList.add('linked')
    $('#skyLink').title=path
    $('#skyLink').lastChild.textContent='SkyDive 連携中'
    save()
  },
  stop(message='連携を終了しました') {
    if (!this.path) return
    this.path=null
    bridge.stopLink()
    $('#skyLink').classList.remove('linked')
    $('#skyLink').removeAttribute('title')
    $('#skyLink').lastChild.textContent='SkyDive'
    toast(message)
  },
}
bridge?.onLinkedCode((path, code)=>{
  if (path!==link.path)return
  if (code===null) {
    link.stop('ファイルを読めないため、連携を終了しました')
    $('#guide').close()
    return
  }
  personalCopy()
  selected.draft=code
  editor.set(code)
  save()
  run()
})
bindGuide(link)
function toast(text) {
  clearTimeout(toastTimer)
  $('#toast').textContent=text
  $('#toast').hidden=false
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2400)
}
function save() {
  try { localStorage.setItem(storeKey,JSON.stringify({items,selected:selected.id,live})) }
  catch { toast('自動保存できません。⌘S でコードを書き出してください。') }
}
function status(kind, text) {
  const el=$('#status')
  el.className=kind
  el.replaceChildren(icon(kind==='error'?'alert':kind==='success'?'success':kind==='draft'?'edit':kind==='off'?'eyeOff':'pending'),text)
  if(kind!=='error') $('#error').hidden=true
}
function refresh() {
  if(selected.draft!==selected.applied)status('draft','未反映の変更')
  else if(!renderer.enabled)status('off','効果を非表示')
  else if(people.current===null || selected.applied==='')status('success','元映像')
  else if(!people.target && people.mixed)status('success','全員に適用できます')
  else status('success','適用中')
}
function feedback(kind, code, message, line, hasPrevious, program) {
  if(kind==='pending') return status('pending','実行中…')
  if(kind==='success') {
    const changedItem=items.find(i=>i.id===program)
    if(changedItem)changedItem.applied=code
    save()
    refresh()
  } else {
    const failed=items.find(i=>i.id===program)
    if(failed && failed!==selected){message=failed.name+'　'+message;line=0}
    errorLine = line
    status('error',hasPrevious?'直前のコードを表示中':'元映像を表示中')
    $('#error span').textContent=(line?line+' 行目　':'')+message
    $('#error').hidden=false
  }
}
$('#error').onclick=()=>editor.go(errorLine||1)
function changed(code) {
  link.stop()
  personalCopy()
  clearTimeout(edited)
  selected.draft=code
  save()
  status('draft',live?'編集中…':'未反映の変更')
  if(live) edited=setTimeout(()=>run(false),400)
}
function run(force=true) {
  clearTimeout(edited)
  if(force) setEnabled(true)
  if(people.target || people.mixed || people.current===null) {
    people.assign(selected.id)
    highlight()
  }
  apply(editor.value)
}
function setEnabled(enabled) {
  const b=$('#bypass')
  renderer.enabled=enabled
  b.replaceChildren(icon(enabled?'eye':'eyeOff'))
  b.setAttribute('aria-pressed',!enabled)
  const label=enabled?'フィルターを非表示':'フィルターを表示'
  b.setAttribute('aria-label',label)
  b.title=label+'  ⌘⇧B'
  if($('#error').hidden)refresh()
}
$('#bypass').onclick=()=>setEnabled(!renderer.enabled)
$('#run').onclick=()=>run()
$('#live').setAttribute('aria-checked',live)
$('#live').onclick=()=>{
  link.stop()
  live=!live
  $('#live').setAttribute('aria-checked',live)
  clearTimeout(edited)
  if (live)run()
  save()
}
function makeCards() {
  cards.replaceChildren()
  for(const item of items) {
    const btn=document.createElement('button')
    btn.className='card'
    btn.title=item.name
    const name=document.createElement('span')
    name.textContent=item.name
    btn.append(sticker(item.id),name)
    btn.onclick=()=>select(item)
    cards.append(btn)
  }
  $('#prev').hidden=$('#next').hidden=items.length<=6
}
function highlight() {
  $('#filename').textContent=selected.name+'.js'
  Array.from(cards.children).forEach((c,i)=>{
    c.setAttribute('aria-pressed',items[i]===selected && people.current!==null && (people.target!==0 || !people.mixed))
    if(items[i]===selected)c.scrollIntoView({block:'nearest',inline:'nearest'})
  })
  const preset=presets.some(p=>p.id===selected.id)
  $('[data-action="restore"]').hidden=!preset
  $('[data-action="delete"]').hidden=preset
}
function select(item) {
  link.stop()
  clearTimeout(edited)
  people.assign(item.id)
  selected=item
  highlight()
  editor.set(item.draft)
  setEnabled(true)
  apply(item.applied)
  save()
}
function add(draft=template,name='マイフィルター',applied=draft) {
  let n=2, unique=name
  while(items.some(i=>i.name===unique)) unique=name+' '+n++
  const item={name:unique,id:crypto.randomUUID(),draft,applied}
  items.push(item)
  makeCards()
  select(item)
  editor.focus(true)
}
$('#add').onclick=()=>add()
$('#prev').onclick=()=>cards.scrollBy({left:-cards.clientWidth*0.9,behavior:'smooth'})
$('#next').onclick=()=>cards.scrollBy({left:cards.clientWidth*0.9,behavior:'smooth'})
cards.addEventListener('wheel',e=>{
  if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&items.length>6) {
    e.preventDefault()
    cards.scrollLeft+=e.deltaY
  }
},{passive:false})
makeCards()
people.reset(selected.id,secondDemoFilter())
editor.set(selected.draft)
highlight()
apply(selected.applied)
save()

function promptAction(title, description, action, name, callback) {
  const modal=$('#prompt'), input=modal.querySelector('input')
  modal.querySelector('h2').textContent=title
  modal.querySelector('p').textContent=description
  modal.querySelector('[type=submit]').textContent=action
  input.hidden=name===null
  input.value=name||''
  modal.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    if(name!==null && !input.value.trim())return input.focus()
    modal.close()
    callback(input.value.trim())
  }
  modal.showModal()
  if(name!==null)input.select()
}
function doRename() {
  promptAction('フィルター名を変更','','変更',selected.name,name=>{
    selected.name=name
    people.paint()
    save()
    makeCards()
    highlight()
  })
}
$('#rename').onclick=doRename
const fileActions={
  rename:doRename,
  duplicate(){add(editor.value,selected.name+' のコピー',selected.applied)},
  restore() {
    promptAction('初期コードに戻しますか？','このフィルターの変更は失われます。','元に戻す',null,()=>{
      const p=presets.find(p=>p.id===selected.id)
      selected.name=p.name
      selected.draft=selected.applied=p.code
      makeCards()
      select(selected)
    })
  },
  delete(){
    promptAction('フィルターを削除しますか？','「'+selected.name+'」のコードも削除されます。','削除',null,()=>{
      const i=items.indexOf(selected)
      people.remove(selected.id,items[i-1].id)
      items.splice(i,1)
      makeCards()
      select(items[i-1]||items[0])
    })
  },
  async copy() {
    try{await navigator.clipboard.writeText(editor.value);toast('コードをコピーしました')}
    catch {editor.focus(true);toast('⌘C でコードをコピー')}
  },
  async save(){await saveAs('js',editor.value,selected.name)},
  async open(){
    if(!bridge)return $('#picker').click()
    try {const code=await bridge.openCode();if(code!==null)load(code)}
    catch{toast('1 MB 以下の .js または .txt ファイルを選んでください')}
  }
}
function load(code) {
  if(new Blob([code]).size>1048576)return toast('1 MB 以下のファイルを選んでください')
  live=false
  $('#live').setAttribute('aria-checked',false)
  add(code,'読み込み','')
  toast('ライブ反映をオフにしました。コードを確認して「実行」を押してください。')
}
$('#picker').onchange=async e=>{
  const f=e.target.files[0]
  if(f)load(await f.text())
  e.target.value=''
}
async function saveAs(kind,data,name) {
  try {
    if(bridge) {
      if(!await bridge.save(kind,data,name))return
    } else {
      const url=URL.createObjectURL(new Blob([data],{type:kind==='png'?'image/png':'text/javascript'}))
      const a=document.createElement('a')
      a.href=url;a.download=name+'.'+kind;a.click()
      setTimeout(()=>URL.revokeObjectURL(url),3000)
    }
    toast(kind==='png'?'写真を保存しました':'コードを書き出しました')
  }catch{toast('保存できませんでした。保存先とファイルサイズをご確認ください。')}
}
$('#shutter').onclick=async ()=>{
  const frame=$('#preview')
  $('#flash').animate([{opacity:0.78},{opacity:0}],{duration:260})
  const blob=await new Promise(resolve=>frame.toBlob(resolve,'image/png'))
  if(!blob)return toast('写真を取得できませんでした')
  const date=new Date()
  const stamp=new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,19).replaceAll(':','-')
  await saveAs('png',await blob.arrayBuffer(),'Lensplay '+stamp.replace('T',' '))
}
$('#pin').onclick=async ()=>{
  const btn=$('#pin')
  const enabled=await bridge.setPinned(btn.getAttribute('aria-pressed')!=='true')
  btn.setAttribute('aria-pressed',enabled)
  toast(enabled?'最前面に固定しました':'固定を解除しました')
}
function expand(force) {
  const on=document.body.classList.toggle('expanded',force??!document.body.classList.contains('expanded'))
  $('#expand').replaceChildren(icon(on?'collapse':'expand'))
  $('#expand').setAttribute('aria-label',on?'編集に戻る':'プレビューを拡大')
  $('#expand').title=(on?'編集に戻る':'プレビューを拡大')+'  ⌘⇧F'
}
$('#expand').onclick=()=>expand()
function closeMenus() {
  $('#cameraMenu').hidden=$('#fileMenu').hidden=true
  $('#more').setAttribute('aria-expanded',false)
  $('#cameraList').setAttribute('aria-expanded',false)
}
function toggleMenu(el, menu) {
  const show=menu.hidden
  closeMenus()
  menu.hidden=!show
  el.setAttribute('aria-expanded',show)
  return show
}
$('#more').onclick=()=>toggleMenu($('#more'),$('#fileMenu'))
$('#cameraList').onclick=()=>{ if(toggleMenu($('#cameraList'),$('#cameraMenu')))camera.devices() }
$('#fileMenu').onclick=e=>fileActions[e.target.closest('button')?.dataset.action]?.()
document.addEventListener('click',e=>{
  if(!e.target.closest('#more,#cameraList'))closeMenus()
})
document.addEventListener('keydown',e=>{
  if(e.isComposing||$('dialog[open]'))return
  const key=e.key.toLowerCase()
  if(key==='escape') {
    if(!$('#fileMenu').hidden||!$('#cameraMenu').hidden) closeMenus()
    else if(document.body.classList.contains('expanded')) expand(false)
    return
  }
  if(!e.metaKey&&!e.ctrlKey)return
  const normal={
    'enter':()=>run(),n:()=>{expand(false);add()},l:()=>{expand(false);editor.focus(true)},s:fileActions.save,
    o:()=>{expand(false);fileActions.open()}
  }
  const shift={s:()=>$('#shutter').click(),m:()=>$('#mirror').click(),b:()=>$('#bypass').click(),f:()=>expand()}
  const action=(e.shiftKey?shift:normal)[key]
  if(action){e.preventDefault();e.stopPropagation();closeMenus();action()}
},true)
const handle=$('#splitter')
handle.onpointerdown=e=>handle.setPointerCapture(e.pointerId)
handle.onpointermove=e=>{
  if(!handle.hasPointerCapture(e.pointerId))return
  const pad=parseInt(getComputedStyle(document.documentElement).getPropertyValue('--pad'))
  const width=innerWidth-pad*2
  const left=Math.max(450, Math.min(width-pad-390,e.clientX-pad*1.5))
  document.body.style.setProperty('--split',left/width*100+'%')
}
handle.ondblclick=()=>document.body.style.removeProperty('--split')
window.addEventListener('pagehide',()=>{
  camera.onChangeSource=null
  camera.stop()
  camera.tracker?.close()
  renderer.clear()
})
