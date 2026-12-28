import {createTracker,topology} from '../src/tracking.js'

const W=800,H=600
const stop=stream=>stream?.getTracks().forEach(t=>t.stop())
const buffer=()=>Object.assign(document.createElement('canvas'),{width:W,height:H})

// Exercise face-dependent commands even if the camera is off or no face is visible.
const point=(x,y)=>({x,y,z:0})
const sample={
  id:1,width:210,height:260,eyeDistance:92,angle:0,smile:0,mouthOpen:0,
  yaw:0,pitch:0,mirrored:true,blinkLeft:0,blinkRight:0,expressions:{},
  eyes:point(400,280),leftEye:point(354,280),rightEye:point(446,280),
  center:point(400,300),nose:point(400,320),forehead:point(400,170),
  mouth:point(400,360),chin:point(400,430),points:Array(478).fill(point(400,300))
}
class Effect {
  constructor(code,error) {
    this.error=error
    this.worker=new Worker(new URL('./effects.worker.js',import.meta.url),{type:'module'})
    this.worker.onmessage=({data})=>{
      if(data.error)return this.fail(data.error)
      if(data.ready)return this.submit(buffer(),[sample],-1)
      clearTimeout(this.timer)
      this.busy=false
      if(this.check) {
        data.result.close()
        this.check()
        this.check=null
      } else {
        this.present?.(data.result,this.version)
        data.result.close()
      }
    }
    this.worker.onerror=e=>this.fail(e.message||'描画を開始できませんでした')
    this.timer=setTimeout(()=>this.fail('描画の準備に時間がかかっています'),12000)
    this.ready=new Promise((resolve,reject)=>{this.check=resolve;this.reject=reject})
    this.worker.postMessage({code,topology})
  }
  async submit(source,faces,version) {
    if(this.busy||this.done)return
    this.version=version
    this.busy=true
    clearTimeout(this.timer)
    this.timer=setTimeout(()=>this.fail('描画時間を超えました'),1800)
    try {
      const frame=await createImageBitmap(source)
      if(this.done)return frame.close()
      this.worker.postMessage({frame,faces,W,H,t:performance.now()/1000},[frame])
    } catch(e){this.fail(e.message)}
  }
  fail(message) {
    if(this.done)return
    if(!this.check)this.error(message)
    this.close(new Error(message))
  }
  close(reason=new Error('キャンセルしました')) {
    clearTimeout(this.timer)
    this.done=true
    this.worker.terminate()
    if(this.check)this.reject(reason)
  }
}

export class Studio {
  constructor(canvas,change,notice) {
    this.change=change
    this.notice=notice
    this.video=Object.assign(document.createElement('video'),{muted:true,playsInline:true})
    this.input=buffer()
    this.output=canvas
    canvas.width=W;canvas.height=H
    this.ctx=canvas.getContext('2d',{alpha:false})
    this.version=0
    this.blank()
  }
  blank() {
    this.version++
    this.ctx.fillStyle='#202124'
    this.ctx.fillRect(0,0,W,H)
  }
  async test(code) {
    const trial=new Effect(code,()=>{})
    try {await trial.ready} finally {trial.close()}
  }
  async use(code) {
    this.loading?.close()
    this.loading=null
    if(this.effect?.code===code&&!this.effect.done)return
    const fx=new Effect(code,msg=>{
      this.blank()
      this.notice('描画を停止しました。'+msg)
    })
    this.loading=fx
    fx.code=code
    try {
      await fx.ready
      if(this.loading!==fx)return
      this.effect?.close()
      this.effect=fx
      fx.present=(frame,v)=>{
        if(this.cam&&v===this.version&&this.effect===fx) {
          this.ctx.drawImage(frame,0,0)
        }
      }
    } catch(e) {
      if(this.loading===fx)this.notice(e.message)
    } finally {if(this.loading===fx)this.loading=null}
  }
  tick=now=>{
    if(!this.cam)return
    this.raf=requestAnimationFrame(this.tick)
    if(now-this.last<41||this.video.readyState<2||this.effect?.busy)return
    this.last=now
    const video=this.video,sw=video.videoWidth,sh=video.videoHeight
    const k=Math.max(W/sw,H/sh)
    const ctx=this.input.getContext('2d',{alpha:false})
    const raw=this.raw.getContext('2d',{alpha:false})
    raw.drawImage(video,(W-sw*k)/2,(H-sh*k)/2,sw*k,sh*k)
    ctx.setTransform(-1,0,0,1,W,0)
    ctx.drawImage(this.raw,0,0)
    ctx.resetTransform()
    let faces=[]
    if(this.tracker) {
      try {
        // Feed the tracker the original orientation, then project back onto the mirror.
        faces=this.tracker.detect(this.raw,now,W,H,true,{scaleX:sw*k/W,scaleY:sh*k/H})
      } catch {
        this.tracker.close();this.tracker=null
        this.notice('顔検出を停止しました。カメラを入れ直してください')
      }
    }
    this.output.dataset.faces=faces.length
    if(this.effect)this.effect.submit(this.input,faces,this.version)
    else if(!this.inRoom)this.ctx.drawImage(this.input,0,0)
  }
  async toggle(kind) {
    if(this[kind]||this[kind+'Request'])return this.off(kind)
    const camera=kind==='cam', key=kind+'Request'
    const name=camera?'カメラ':'マイク'
    const request={}
    this[key]=request
    this.change()
    const expire=setTimeout(()=>{
      if(this[key]!==request)return
      this.off(kind)
      this.notice(name+'の接続がタイムアウトしました。別の画面に許可ダイアログがないか確認してください')
    },30000)
    try {
      const stream=await navigator.mediaDevices.getUserMedia(camera?
        {video:{width:{ideal:800},height:{ideal:600},frameRate:{ideal:24}},audio:false}:
        {video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
      if(this[key]!==request)return stop(stream)
      request.stream=stream
      if(camera){
        this.video.srcObject=stream
        await this.video.play()
        if(this[key]!==request)return stop(stream)
        this.last=0
        this.raw??=buffer()
        this.tracker?.reset()
        if(!this.tracker&&!this.tracking) {
          this.tracking=true
          createTracker().then(tracker=>{
            if(this.closed)tracker.close()
            else this.tracker=tracker
          }).catch(()=>this.notice('顔検出の準備に失敗しました。再読み込みしてください'))
            .finally(()=>this.tracking=false)
        }
        this.raf=requestAnimationFrame(this.tick)
      }
      stream.getTracks()[0].onended=()=>{if(this[kind]===stream)this.off(kind)}
      this[kind]=stream
      this[key]=null
      this.change()
    } catch(e) {
      if(this[key]!==request)return
      this.off(kind)
      this.notice(name+(e.name==='NotAllowedError'?'の使用をブラウザとOSで許可してください':'が使えません。接続を確認してください'))
    } finally {clearTimeout(expire)}
  }
  off(kind) {
    stop(this[kind+'Request']?.stream)
    this[kind+'Request']=null
    stop(this[kind])
    this[kind]=null
    if(kind==='cam') {
      this.video.srcObject=null
      cancelAnimationFrame(this.raf)
      this.blank()
      this.output.dataset.faces=0
    }
    this.change()
  }
  close() {
    this.closed=true
    this.off('mic')
    this.off('cam')
    this.tracker?.close()
    this.effect?.close()
    this.loading?.close()
    this.loading=null
  }
}
