import {createTracker,topology} from '../src/tracking.js'
import {paint} from './paint.js'
import {Effect,W,H,buffer,mobile} from './effect.js'
import {fixture,loadPortrait} from './test-face.js'

const fps=mobile?15:24
const stop=stream=>stream?.getTracks().forEach(t=>t.stop())
export class Studio {
  constructor(canvas,change,notice,showIssue) {
    this.change=change
    this.notice=notice
    this.showIssue=showIssue
    this.fps=fps
    this.video=Object.assign(document.createElement('video'),{muted:true,defaultMuted:true,autoplay:true,playsInline:true})
    this.video.className='camera-source'
    this.video.setAttribute('aria-hidden','true')
    canvas.before(this.video)
    this.onVisible=()=>{
      if(document.hidden||!this.cam)return
      this.lastFrame=performance.now()
      this.video.play().catch(()=>this.problem('カメラの再生が一時停止しました'))
    }
    document.addEventListener('visibilitychange',this.onVisible)
    this.stage=buffer().getContext('2d',{alpha:false})
    this.input=buffer()
    this.output=canvas
    canvas.width=W;canvas.height=H
    this.ctx=canvas.getContext('2d',{alpha:false})
    this.version=0
    this.blank()
  }
  blank() {
    this.version++
    this.output.dataset.ready='false'
    this.ctx.fillStyle='#202124'
    this.ctx.fillRect(0,0,W,H)
  }
  // A private canvas and VM keep the draft out of captureStream and shared state.
  async preview(code,canvas,label,signal,error,asset) {
    const photo=await loadPortrait()
    if(signal.aborted)return
    const example=fixture(W,H)
    const fx=new Effect(code,error,asset)
    signal.addEventListener('abort',()=>fx.close(),{once:true})
    await fx.ready
    if(signal.aborted)return
    canvas.width=W;canvas.height=H
    const target=canvas.getContext('2d')
    const source=buffer(),ctx=source.getContext('2d')
    fx.present=(frame,faces,json)=>paint(target,frame,faces,topology,json,fx.sprite)
    let last=-Infinity
    const tick=now=>{
      if(signal.aborted||this.closed||fx.done)return
      requestAnimationFrame(tick)
      if(fx.busy||now-last<80||document.hidden)return
      last=now
      if(this.cam&&this.faces.length&&!this.stalled) {
        ctx.drawImage(this.input,0,0)
        label.textContent='自分だけのプレビュー'
        fx.submit(source,this.faces)
      } else {
        label.textContent='サンプルでプレビュー中'
        example.draw(ctx,photo)
        fx.submit(source,[example.face])
      }
    }
    tick(performance.now())
  }
  async test(code,asset) {
    const trial=new Effect(code,()=>{},asset)
    try {await trial.ready} finally {trial.close()}
  }
  problem(message,filter=false) {
    this.blank()
    this.showIssue(message,filter)
  }
  async use(code,asset) {
    this.asset=asset
    this.code=code
    this.loading?.close()
    this.loading=null
    this.bypass=false
    if(this.effect?.code===code&&this.effect.asset===asset&&!this.effect.done)return
    this.filterError=''
    this.showIssue('')
    let fx
    try {
      fx=new Effect(code,msg=>{
        this.filterError=msg
        if(this.cam)this.problem(msg,true)
      },asset)
      this.loading=fx
      await fx.ready
      if(this.loading!==fx)return
      this.effect?.close()
      this.effect=fx
      fx.present=(source,faces,json,v)=>{
        if(!this.cam||v!==this.version||this.effect!==fx||this.bypass)return
        paint(this.stage,source,faces,topology,json,fx.sprite)
        this.ctx.drawImage(this.stage.canvas,0,0)
        if(this.output.dataset.ready!=='true')this.output.dataset.ready='true'
      }
    } catch(e) {
      if(!this.closed&&(!fx||this.loading===fx)){
        this.effect?.close()
        this.effect=null
        this.filterError=e.message
        if(this.cam)this.problem(e.message,true)
      }
    } finally {if(this.loading===fx)this.loading=null}
  }
  allowPlain() {
    if(!this.filterError||!this.cam)return
    this.bypass=true
    this.showIssue('')
  }
  tick=now=>{
    if(!this.cam)return
    this.raf=requestAnimationFrame(this.tick)
    const video=this.video,sw=video.videoWidth,sh=video.videoHeight
    if(document.hidden)return
    if(now-this.lastFrame>6000&&!this.stalled){
      this.stalled=true
      this.problem('カメラから映像が届きません')
    }
    if(now-this.last<1000/fps-2||video.readyState<2||!sw||!sh||this.effect?.busy)return
    if(video.paused||this.cam.getVideoTracks()[0]?.muted)return
    this.lastFrame=this.last=now
    if(this.stalled){
      this.stalled=false
      if(!this.filterError)this.showIssue('')
    }
    const k=Math.max(W/sw,H/sh)
    const ctx=this.input.getContext('2d',{alpha:false})
    const raw=this.raw.getContext('2d',{alpha:false})
    raw.drawImage(video,(W-sw*k)/2,(H-sh*k)/2,sw*k,sh*k)
    ctx.setTransform(-1,0,0,1,W,0)
    ctx.drawImage(this.raw,0,0)
    ctx.resetTransform()
    if(this.tracker&&!this.bypass&&now-this.detectedAt>=this.detectInterval) {
      try {
        const start=performance.now()
        this.faces=this.tracker.detect(this.raw,now,W,H,true,{scaleX:sw*k/W,scaleY:sh*k/H})
        this.detectedAt=now
        this.detectInterval=Math.min(250,Math.max(mobile?90:0,(performance.now()-start)*2))
      } catch {
        this.faces=[]
        this.tracker.close();this.tracker=null
        this.notice('顔検出を停止しました。カメラを入れ直してください')
      }
    }
    this.output.dataset.faces=this.faces.length
    if(!this.inRoom||this.bypass){
      this.ctx.drawImage(this.input,0,0)
      if(this.output.dataset.ready!=='true')this.output.dataset.ready='true'
    } else this.effect?.submit(this.input,this.faces,this.version)
  }
  async toggle(kind) {
    if(this[kind]||this[kind+'Request'])return this.off(kind)
    const camera=kind==='cam', key=kind+'Request'
    const name=camera?'カメラ':'マイク'
    if(camera)this.showIssue('')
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
        {video:{width:{ideal:W},height:{ideal:H},frameRate:{ideal:fps},facingMode:{ideal:'user'}},audio:false}:
        {video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
      if(this[key]!==request)return stop(stream)
      request.stream=stream
      if(camera){
        this.video.srcObject=stream
        await this.video.play()
        if(this[key]!==request)return stop(stream)
        this.last=this.detectedAt=this.detectInterval=0
        this.lastFrame=performance.now()
        this.stalled=false
        this.faces=[]
        if(this.filterError&&!this.bypass)this.showIssue(this.filterError,true)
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
      this.showIssue('')
      this.video.srcObject=null
      cancelAnimationFrame(this.raf)
      this.blank()
      this.output.dataset.faces=0
    }
    this.change()
  }
  close() {
    this.closed=true
    document.removeEventListener('visibilitychange',this.onVisible)
    this.video.remove()
    this.off('mic')
    this.off('cam')
    this.tracker?.close()
    this.effect?.close()
    this.loading?.close()
    this.loading=null
  }
}
