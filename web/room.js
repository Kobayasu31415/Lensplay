import {spriteStore} from './sprite.js'
import {joinRoom,getRelaySockets} from 'trystero'
import {presets} from '../src/presets.js'

const relays=['wss://yabu.me','wss://relay.nostr.net','wss://relay.ditto.pub','wss://nostr-01.yakihonne.com','wss://relay.primal.net','wss://relay.nostr.com']
const named=s=>typeof s==='string'&&s.length<=24&&s.trim().length>0
const cat=`// 黒猫。パーツの色や動きは個別に変更できます
if (!face) return

parts.catEars({ twitch: 1 })
parts.blush()
parts.whiskers({ count: 3 })
parts.catNose()`

export const originals=[...presets,{id:'none',name:'なし',code:'// フィルターなし'}]
  .map(({id,name,code})=>({id,name,code:id==='cat'?cat:code}))
export function validScene(value) {
  const list=value?.items
  return Array.isArray(list)&&list.length<=24&&list.length>=originals.length&&
    list.some(f=>f?.id===value.active)&&list.every((f,i)=>named(f?.name)&&
      (i<originals.length?f.id===originals[i].id:typeof f.id==='string'&&/^fx-[a-f0-9-]{36}$/.test(f.id))&&
      f.asset===undefined&&(f.spriteId===undefined||typeof f.spriteId==='string'&&/^[a-f0-9]{64}$/.test(f.spriteId))&&
      typeof f.code==='string'&&f.code.length<=12000)&&
    new Set(list.map(f=>f.id)).size===list.length
}
const validPerson=p=>named(p?.name)&&typeof p.cam==='boolean'&&typeof p.mic==='boolean'
export function connect({id,password,name,create,stream,profile},ui) {
  const room=joinRoom({appId:'lensplay-web-rooms-v1',password,identity:'none',maxUsers:4,
    relayConfig:{urls:relays},maxReceiveBytes:262144},id)
  const scene=room.makeState('filters',null,{maxBytes:56000,validate:validScene})
  const people=room.makeUserState('person',null,{maxBytes:512,validate:validPerson})
  const peers=new Map()
  const sprites=spriteStore(room,peers)
  let syncing
  let synced=false,closed=false,audio=null,timeout,mismatch=false
  const safe=fn=>(...args)=>{if(!closed)return fn(...args)}
  const report=safe(()=>ui.count(peers.size+1,Object.values(getRelaySockets()).some(ws=>ws.readyState===1)))
  function add(media,target) {
    room.addStream(media,{target}).catch(safe(()=>ui.notice('映像・音声を送信できませんでした。再入室してください')))
  }
  function send(target){
    add(stream,target)
    if(audio)add(audio,target)
  }
  const timer=setInterval(report,2000)
  scene.onChange(safe(async value=>{
    if(!validScene(value))return
    syncing?.abort()
    syncing=new AbortController()
    const {signal}=syncing
    try{value=await sprites.unpack(value,signal)}
    catch(e){
      if(!signal.aborted)(synced?ui.notice:ui.fail)(e.message)
      return
    }
    if(signal.aborted)return
    if(!synced){
      clearTimeout(timeout)
      ui.enter()
      synced=true
      for(const peer of peers.keys())send(peer)
    }
    ui.scene(value)
  }))
  people.onChange(safe((p,{userId})=>{
    if(validPerson(p))for(const [peer,user] of peers)if(user===userId)ui.person(peer,p)
  }))
  room.onPeerJoin(safe(({peerId,userId})=>{
    peers.set(peerId,userId)
    ui.person(peerId,people.get(userId))
    report()
    if(synced)send(peerId)
  }))
  room.onPeerStream(safe((media,{peerId})=>ui.stream(peerId,media)))
  room.onPeerLeave(safe(({peerId})=>{
    peers.delete(peerId)
    ui.remove(peerId)
    report()
  }))
  room.onError(safe(({code})=>{
    console.warn('Room connection:',code)
    if(!synced&&code==='room-full')ui.fail('ルームは満員です（最大4人）')
    if(!synced&&code==='identity-failed')ui.fail('このブラウザでは入室できません')
    // A mistyped password in *another* tab must not abort a valid join.
    if(!synced&&!create&&code==='decrypt-failed')mismatch=true
  }))
  timeout=setTimeout(safe(()=>ui.fail(mismatch?'パスワードや接続相手の在室状況を確認してください':create?'接続できません。通信環境を確認してください':
    '接続できません。ID・パスワード、相手の在室状況や通信環境を確認してください')),25000)
  const update=safe((p,mic)=>{
    if(mic!==audio){
      if(audio)room.removeStream(audio)
      audio=mic
      if(audio&&synced)add(audio)
    }
    return people.set({name,...p}).catch(safe(()=>ui.notice('参加情報の更新に失敗しました')))
  })
  room.ready.then(safe(async()=>{
    await update(profile,null)
    if(create&&!closed)await scene.set({items:originals,active:'cat'})
    report()
  })).catch(safe(()=>ui.fail('ルームを準備できませんでした。もう一度試してください')))
  return {
    update,
    set:async value=>{
      value=await sprites.pack(value)
      if(!validScene(value)||new TextEncoder().encode(JSON.stringify(value)).length>54000)
        throw Error('フィルター数またはコードの上限を超えました')
      await scene.set(value)
    },
    close(){
      closed=true
      syncing?.abort()
      clearInterval(timer);clearTimeout(timeout)
      stream.getTracks().forEach(track=>track.stop())
      room.leave().catch(()=>{})
    }
  }
}
