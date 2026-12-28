import './style.css'
import {createElement,Mic,MicOff,Video,VideoOff,PhoneOff,ArrowRight,LoaderCircle,Users} from 'lucide'
import {icon,setIcons,sticker} from '../src/art.js'
import {makeEditor} from '../src/editor.js'
import {Studio} from './media.js'
import {connect} from './room.js'

const $=s=>document.querySelector(s)
const glyph=i=>createElement(i,{width:19,height:19,'stroke-width':1.9,'aria-hidden':'true'})
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),i=>alphabet[i%32]).join('')
const format=id=>id.match(/.{1,4}/g)?.join('-')||''
const clean=id=>id.replace(/[-\s]/g,'').toUpperCase()
const valid=id=>id.length===12&&[...id].every(c=>alphabet.includes(c))
const initial=clean(new URLSearchParams(location.hash.slice(1)).get('room')||'')
let generated={id:format(random(12)),password:random(14)}
let join={id:valid(initial)?format(initial):'',password:''}
let creating,connection,details,studio,entered=false,current,busy=false,timer,session=0
let scene,drafts=new Map(),pendingCode
const permissionHint='ブラウザとOSの許可画面を確認してください'
const remote=new Map()
const editor=makeEditor($('#editor'),edit,run,{room:true})
setIcons()
function notice(text) {
  $('#toast').textContent=text
  $('#toast').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').hidden=true,5200)
}
function guidance(text='') {
  $('#info').classList.toggle('problem',!!text)
  $('#info').textContent=text||(creating?'最大4人。パスワードを消すとIDだけで参加できます。':'招待されたIDと、設定されている場合はパスワードを入力してください。')
}
function conceal(hidden) {
  $('#password').type=hidden?'password':'text'
  const button=$('#reveal')
  button.title=hidden?'パスワードを表示':'パスワードを隠す'
  button.setAttribute('aria-label',button.title)
  button.replaceChildren(icon(hidden?'eye':'eyeOff'))
}
function mode(create) {
  if(creating!==undefined)Object.assign(creating?generated:join,{id:$('#room').value,password:$('#password').value})
  creating=create
  $('#create').setAttribute('aria-pressed',create)
  $('#join').setAttribute('aria-pressed',!create)
  const fields=create?generated:join
  $('#room').value=fields.id
  $('#room').readOnly=create
  $('#password').value=fields.password
  $('#regen').hidden=!create
  conceal(true)
  $('#submit').replaceChildren(create?'ルームを作成':'ルームに参加',glyph(ArrowRight))
  guidance()
}
$('#create').onclick=()=>mode(true)
$('#join').onclick=()=>mode(false)
$('#regen').onclick=()=>$('#room').value=format(random(12))
$('#reveal').onclick=()=>conceal($('#password').type==='text')
$('#room').onblur=()=>$('#room').value=format(clean($('#room').value))
$('#nickname').value=sessionStorage.getItem('lp-name')||''
mode(!join.id)
function pending(wait) {
  for(const el of $('#lobby').elements)el.disabled=wait&&el.id!=='cancel'
  $('#cancel').hidden=!wait
  if(wait)$('#submit').replaceChildren(glyph(LoaderCircle),creating?'ルームを準備中':'ルームを探しています')
  else mode(creating)
}
function profile(){return {mic:!!studio.mic,cam:!!studio.cam}}
function mediaChanged() {
  for(const kind of ['mic','cam']) {
    const enabled=!!studio[kind],loading=!!studio[kind+'Request'],button=$('#'+kind)
    const label=kind==='mic'?'マイク':'カメラ'
    button.replaceChildren(glyph(loading?LoaderCircle:kind==='cam'?enabled?Video:VideoOff:enabled?Mic:MicOff))
    button.title=label+(loading?'の接続をキャンセル':enabled?'をオフ':'をオン')
    button.setAttribute('aria-pressed',enabled)
    button.setAttribute('aria-label',button.title)
  }
  $('#camera').hidden=!studio.cam
  $('#mine .avatar').hidden=!!studio.cam
  $('#privacy').textContent=studio.camRequest||studio.micRequest?'ブラウザとOSの許可画面を確認してください':
    !studio.cam&&!studio.mic?'カメラとマイクはオフです':'入室するまで映像と音声は共有されません'
  if(entered) {
    connection.update(profile(),studio.mic)
    localTag()
    if(studio.camRequest||studio.micRequest)notice(permissionHint)
    else if($('#toast').textContent===permissionHint)$('#toast').hidden=true
  }
}
function localTag() {
  $('#local-tag').replaceChildren(...studio.mic?[]:[glyph(MicOff)],details.name+'（自分）')
}
function resetStudio() {
  studio=new Studio($('#camera'),mediaChanged,notice,(message,filter)=>{
    $('#camera-issue').hidden=!message
    $('#camera-issue span').textContent=filter?'フィルターを描画できません。'+message:message
    $('#plain').hidden=!filter
  })
  mediaChanged()
}
resetStudio()
$('#camera-retry').onclick=()=>{
  if(!$('#plain').hidden)studio.use(studio.code)
  else {
    studio.off('cam')
    studio.toggle('cam')
  }
}
$('#plain').onclick=()=>{
  studio.allowPlain()
  $('#effect').textContent='自分のみ加工なし'
}
$('#mic').onclick=()=>studio.toggle('mic')
$('#cam').onclick=()=>studio.toggle('cam')
$('#hangup').replaceChildren(glyph(PhoneOff))
$('#hangup').onclick=()=>leave()
$('#cancel').onclick=()=>leave()

function enter(){
  entered=true
  document.body.classList.add('call')
  $('#lobby').hidden=true
  for(const id of ['strip','panel','invite','count','room-id','effect','hangup'])$('#'+id).hidden=false
  $('#privacy').hidden=true
  $('#room-id').textContent=format(details.id)
  mediaChanged()
  count(1,true)
}
function count(n,online) {
  $('#grid').dataset.count=n
  $('#count').replaceChildren(glyph(Users),n+'人')
  $('#count').title=online?'接続中':'接続先を検索中'
  $('#count').classList.toggle('offline',!online)
  if(entered&&n===1&&innerWidth>740)$('#count').lastChild.textContent=online?'1人 ・ 招待待ち':'1人 ・ 再接続中'
}
function person(id,p) {
  let tile=remote.get(id)
  if(!tile){
    tile=document.createElement('div')
    tile.className='tile remote'
    tile.innerHTML='<div class="avatar"><div class="mascot"></div></div><video muted playsinline autoplay></video><audio autoplay></audio><span class="tag"></span>'
    remote.set(id,tile)
    $('#grid').append(tile)
  }
  tile.querySelector('.tag').replaceChildren(...p?.mic?[]:[glyph(MicOff)],p?.name||'参加者')
  tile.querySelector('.avatar').hidden=!!p?.cam
  const video=tile.querySelector('video')
  video.hidden=!p?.cam
  if(p?.cam&&video.srcObject&&video.paused)video.play().catch(()=>$('#unmute').hidden=false)
  if(!p?.mic)tile.querySelector('audio').muted=true
  else tile.querySelector('audio').muted=false
  return tile
}
function receive(id,stream) {
  const tile=remote.get(id)||person(id)
  const audio=!!stream.getAudioTracks().length
  const media=tile.querySelector(audio?'audio':'video')
  media.srcObject=stream
  media.play().catch(()=>{$('#unmute').hidden=false})
}
$('#unmute').onclick=async()=>{
  $('#unmute').hidden=true
  for(const media of document.querySelectorAll('.remote audio,.remote video:not([hidden])'))if(media.srcObject)await media.play().catch(()=>$('#unmute').hidden=false)
}
function remove(id){
  const tile=remote.get(id)
  for(const media of tile?.querySelectorAll('audio,video')||[]){media.pause();media.srcObject=null}
  tile?.remove();remote.delete(id)
}
$('#lobby').onsubmit=e=>{
  e.preventDefault()
  if(connection)return
  const id=clean($('#room').value),name=$('#nickname').value.trim(),password=$('#password').value
  if(!name)return guidance('表示名を入力してください')
  if(!valid(id))return guidance('12文字のルームIDを確認してください')
  if(!window.isSecureContext||!window.RTCPeerConnection)return guidance('HTTPS または localhost で開いてください')
  sessionStorage.setItem('lp-name',name)
  pending(true)
  details={name,id,password}
  try {
    // Do not transmit the pre-join preview while the room filter is loading.
    studio.inRoom=true
    studio.blank()
    connection=connect({...details,create:creating,profile:profile(),stream:studio.output.captureStream(studio.fps)},
      {notice,enter,count,person,stream:receive,remove,scene:sync,fail:leave})
  } catch(err){ console.error(err);leave('WebRTCを開始できませんでした。最新のブラウザで開いてください') }
}
function leave(reason) {
  const wasInside=entered
  session++
  entered=false
  connection?.close();connection=null
  for(const id of remote.keys())remove(id)
  studio.close()
  resetStudio()
  details=null
  scene=current=null
  drafts.clear()
  editor.set('')
  busy=false
  $('#run').disabled=false
  $('#issue').hidden=true
  document.body.classList.remove('call')
  for(const id of ['strip','panel','invite','count','room-id','effect','hangup','unmute','toast'])$('#'+id).hidden=true
  $('#privacy').hidden=$('#lobby').hidden=false
  $('#grid').dataset.count=1
  $('#local-tag').textContent='プレビュー'
  for(const d of document.querySelectorAll('dialog[open]'))d.close()
  $('#share-pass').textContent=$('#copybox').value=''
  if(wasInside&&creating){
    $('#room').value=format(random(12));$('#password').value=random(14)
  }
  pending(false)
  if(reason)guidance(reason)
}
window.addEventListener('pagehide',()=>{if(connection||studio.cam||studio.mic)leave()})

function edit(code) {
  if(!current)return
  if(code===current.code)drafts.delete(current.id)
  else drafts.set(current.id,code)
  $('#issue').hidden=true
  status()
}
function status() {
  $('#status').textContent=busy?'確認中…':drafts.has(current.id)?'手元で編集中':'全員で共有中'
  $('#reset').disabled=!drafts.has(current.id)
}
function sync(value) {
  const next=value.items.find(f=>f.id===value.active)
  const changed=next.id!==current?.id||next.code!==current?.code
  const conflict=next.id===current?.id&&changed&&drafts.has(next.id)&&next.code!==drafts.get(next.id)
  current=next
  scene=value
  if(drafts.get(next.id)===next.code)drafts.delete(next.id)
  if(changed){
    $('#issue').hidden=true
    studio.use(next.code)
    const code=drafts.get(next.id)??next.code
    if(editor.value!==code)editor.set(code)
    if(conflict)notice('共有コードが更新されました。手元の下書きは保持しています')
  }
  $('#filename').textContent=next.name
  $('#effect').textContent=studio.bypass?'自分のみ加工なし':next.name
  status()
  const choices=$('#choices')
  choices.replaceChildren()
  for(const item of value.items) {
    const b=document.createElement('button')
    b.dataset.id=item.id
    b.setAttribute('aria-pressed',item.id===next.id)
    b.title=item.name+' に全員を切り替え'
    const label=document.createElement('span')
    label.textContent=item.name
    b.append(item.id==='none'?icon('off'):sticker(item.id),label)
    b.onclick=()=>{if(!busy&&item.id!==current.id)connection.set({...scene,active:item.id}).catch(fail)}
    choices.append(b)
  }
  const active=choices.querySelector('[aria-pressed=true]')
  choices.scrollLeft=active.offsetLeft-choices.clientWidth/2+active.offsetWidth/2
}
function fail(err){
  $('#issue').hidden=false
  $('#issue').textContent=err.message.slice(0,240)
}
async function publish(item,add=false) {
  if(busy||!current)return
  const before=scene,token=session
  busy=true
  $('#run').disabled=true
  status()
  $('#issue').hidden=true
  try {
    if(item.code.length>12000)throw Error('コードは12,000文字以内で入力してください')
    await studio.test(item.code)
    if(session!==token)return
    if(scene!==before)throw Error('共有コードが更新されました。内容を確認して再度適用してください')
    const items=add?[...scene.items,item]:scene.items.map(f=>f.id===item.id?item:f)
    await connection.set({items,active:item.id})
    if(token===session)notice('全員のフィルターを更新しました')
  } catch(err){if(session===token)fail(err)}
  finally {
    if(token===session){busy=false;$('#run').disabled=false;status()}
  }
}
function run(){if(current)publish({...current,code:editor.value})}
$('#run').onclick=run
$('#reset').onclick=()=>{editor.set(current.code);edit(current.code)}
const template='// 鼻先を追いかける丸\nif (!face) return\n\nonFace("nose", () => {\n  ctx.fillStyle = "#ff6346"\n  ctx.beginPath()\n  ctx.arc(0, 0, 7 + Math.sin(t * 3), 0, 7)\n  ctx.fill()\n})'
function add(copy){
  pendingCode=copy?editor.value:template
  $('#newname').value=copy?current.name.slice(0,19)+' コピー':'フィルター '+(scene.items.length-6)
  $('#add').showModal()
  $('#newname').select()
}
$('#new').onclick=()=>add(false)
$('#duplicate').onclick=()=>add(true)
$('#add form').onsubmit=e=>{
  e.preventDefault()
  const name=$('#newname').value.trim()
  if(!name)return
  $('#add').close()
  publish({name,id:'fx-'+crypto.randomUUID(),code:pendingCode},true)
}
$('#help').onclick=()=>{$('#guide').showModal();$('#guide').scrollTop=0}
$('#api').onclick=()=>{$('#guide').showModal();$('#reference').scrollIntoView()}
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
$('#invite').onclick=()=>{
  $('#share-id').textContent=format(details.id)
  $('#share-pass').textContent=details.password||'なし（空欄で参加）'
  $('#share-note').textContent=details.password
    ?'リンクにパスワードは含まれません。信頼できる相手にだけ共有してください。'
    :'IDを知っている人は誰でも参加できます。信頼できる相手にだけ共有してください。'
  $('#copied').textContent=isLocal?'ローカル版です。別の端末では同じWeb版をHTTPSで開き、招待文に沿って参加してください。':''
  $('#copybox').hidden=true
  $('#share').showModal()
}
const isLocal=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
async function copy(full) {
  const url=new URL(location.pathname,location.origin)
  url.hash='room='+format(details.id)
  const pass=details.password?'パスワード  '+details.password:'パスワードは空欄のまま参加してください'
  const text=full?'Lensplay に参加しよう\n'+url+'\nルームID  '+format(details.id)+'\n'+pass:String(url)
  try {
    await navigator.clipboard.writeText(text)
    $('#copied').textContent=full?'招待文をコピーしました':'リンクをコピーしました'
  } catch {
    $('#copybox').hidden=false
    $('#copybox').value=text
    $('#copybox').select()
    $('#copied').textContent='選択したテキストをコピーしてください'
  }
}
$('#copy').onclick=()=>copy(true)
$('#copy-link').onclick=()=>copy(false)
