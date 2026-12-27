import {createTracker} from './tracking.js'
import {icon} from './art.js'

const $ = sel => document.querySelector(sel)
export class Camera {
  constructor(renderer, options = {}) {
    this.renderer = renderer
    this.source = document.createElement('canvas')
    this.raw = document.createElement('canvas')
    this.view = $('#preview')
    this.faces = []
    this.tracks = []
    this.onFaces = options.onFaces
    this.onChangeSource = options.onChangeSource
    this.demos = { pair:new Image(), solo:new Image() }
    this.demos.pair.src = '/pair.png'
    this.demos.solo.src = '/demo.png'
    this.mode=options.mode||'pair'
    this.video = document.createElement('video')
    this.video.muted = true
    this.video.playsInline = true
    this.demoFlip = false
    this.videoFlip = true
    this.stamp = 0
    this.frames = 0
    this.last = 0
    this.busy = false
    this.alert = $('#cameraAlert')
    this.alert.querySelector('button').onclick = () => this.alert.hidden = true
    $('#mirror').onclick = () => {
      if (this.live) this.videoFlip = !this.videoFlip
      else this.demoFlip = !this.demoFlip
      this.invalidate()
    }
    $('#cameraToggle').onclick = () => this.live ? this.stop() : this.start(this.device)
    this.size = new ResizeObserver(()=>this.invalidate())
    this.size.observe($('#stage'))
    this.setup()
  }
  get demo(){return this.demos[this.mode]}
  resetPeople(){
    this.tracker?.reset()
    this.renderer.session++
    this.tracks=[]
    this.faces=[]
    this.onChangeSource?.(this.live ? 'camera' : this.mode)
  }
  async setup() {
    await this.demo.decode()
    this.invalidate()
    requestAnimationFrame(t=>this.frame(t))
    try {
      this.tracker = await createTracker()
      this.invalidate()
    } catch(e) {
      console.error(e)
      this.trackingError()
    }
  }
  trackingError() {
    this.tracker?.close()
    this.tracker = null
    this.error = true
    this.tracks = []
    this.faces = []
    this.warn('顔検出を開始できませんでした。アプリを開き直してください。映像全体の加工は引き続き使えます。')
  }
  get live() {return !!this.video.srcObject && this.video.readyState >= 2}
  get flip() {return this.live ? this.videoFlip : this.demoFlip}
  invalidate() {
    const rect = $('#stage').getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const w = 1280
    const h = Math.min(1920,Math.round(w * rect.height / rect.width / 2)*2)
    for(const canvas of [this.source, this.view, this.raw]) {
      if (canvas.width !== w || canvas.height !== h) {canvas.width=w;canvas.height=h}
    }
    this.renderer.generation++
    this.dirty = true
    this.lastVideoTime = -1
    $('#mirror').setAttribute('aria-pressed',this.flip)
  }
  frame(now) {
    requestAnimationFrame(t=>this.frame(t))
    if (document.hidden || now - this.last < 30 && !this.dirty) return
    this.last = now
    const live = this.live
    const src = live ? this.video : this.demo
    const w = this.raw.width, h = this.raw.height
    if (this.dirty || this.wasLive !== live || (live && this.lastVideoTime !== src.currentTime)) {
      const sw = live ? src.videoWidth : src.naturalWidth
      const sh = live ? src.videoHeight : src.naturalHeight
      if (!(sw && sh)) return
      const scale = Math.max(w/sw,h/sh)
      const context = this.raw.getContext('2d',{alpha:false})
      context.drawImage(src,(w-sw*scale)/2,(h-sh*scale)/2,sw*scale,sh*scale)
      if (this.tracker) {
        try {
          // A still has no elapsed motion. Keep its IDs while resizing or mirroring.
          const stamp = live ? now : (this.stillClock = (this.stillClock || 0) + 35)
          this.faces = this.tracker.detect(this.raw,stamp,w,h,this.flip,{scaleX:sw*scale/w, scaleY:sh*scale/h})
          this.tracks = this.tracker.tracks
        } catch(e) {console.error(e); this.trackingError()}
      }
      const source = this.source.getContext('2d',{alpha:false})
      source.setTransform(this.flip?-1:1,0,0,1,this.flip?w:0,0)
      source.drawImage(this.raw,0,0)
      source.resetTransform()
      this.dirty=false
      this.lastVideoTime = src.currentTime
      this.wasLive = live
      if(this.tracker || this.error)this.onFaces?.(this.faces,this.tracks)
      const status = this.faces.length>1 ? this.faces.length+'人を検出' : this.faces.length ? '顔を検出' : this.tracker ? '顔を探しています' : this.error ? '検出エラー' : '準備中'
      if ($('#trackerText').textContent !== status) {
        $('#trackerText').textContent = status
        $('.readout').classList.toggle('found',!!this.faces.length)
      }
    }
    this.renderer.draw(this.source,this.faces,now)
    this.frames++
    if (now - this.stamp > 1000) {
      const fps = Math.round(this.frames * 1000 / (now-this.stamp))
      $('#stats').textContent = live ? fps + ' FPS' : w + ' × ' + h
      this.frames=0; this.stamp=now
    }
  }
  warn(message) {
    this.alert.querySelector('span').textContent = message
    this.alert.hidden = false
  }
  update() {
    const toggle = $('#cameraToggle')
    toggle.disabled = this.busy
    toggle.replaceChildren(icon(this.live?'stop':'video'),this.busy?'接続中…':this.live?'カメラを停止':'カメラを開始')
    $('#mode').textContent = this.live ? 'LIVE' : 'デモ'
    $('.cameraGroup').classList.toggle('running',this.live)
    $('#stage').classList.toggle('streaming',this.live)
  }
  async start(deviceId) {
    if (this.busy) return
    this.busy = true
    this.alert.hidden = true
    this.update()
    const old = this.video.srcObject
    let stream
    try {
      const video={width:{ideal:1280},height:{ideal:960},frameRate:{ideal:30}}
      if(deviceId) video.deviceId={exact:deviceId}
      stream=await navigator.mediaDevices.getUserMedia({video,audio:false})
      this.video.srcObject = stream
      await this.video.play()
      old?.getTracks().forEach(track=>track.stop())
      const track = stream.getVideoTracks()[0]
      this.device = track.getSettings().deviceId
      this.resetPeople()
      track.onended = () => {
        if (this.video.srcObject !== stream) return
        this.stop()
        this.warn('カメラの接続が切れました。デモに戻りました。')
      }
    } catch(e) {
      stream?.getTracks().forEach(track=>track.stop())
      if (this.video.srcObject !== old) {this.video.srcObject=old;if (old) this.video.play().catch(()=>this.stop())}
      if (!old) this.device = null
      this.warn(e.name === 'NotAllowedError' ? 'カメラが許可されていません。Mac の「システム設定」→「プライバシーとセキュリティ」→「カメラ」で Lensplay を許可してください。' :
        e.name === 'NotFoundError' || e.name==='OverconstrainedError' ? 'カメラが見つかりません。接続を確認するか、別のカメラを選んでください。' : 'カメラを開始できませんでした。ほかのカメラアプリを終了してからお試しください。')
    } finally {
      this.busy=false
      this.update()
      this.invalidate()
    }
  }
  stop(mode=this.mode) {
    const changed=!!this.video.srcObject || this.mode!==mode
    this.mode=mode
    this.video.srcObject?.getTracks().forEach(track=>track.stop())
    this.video.srcObject=null
    if(changed)this.resetPeople()
    this.invalidate()
    this.update()
  }
  async devices() {
    const menu = $('#cameraMenu')
    menu.replaceChildren()
    const label = document.createElement('small')
    label.textContent='映像ソース'
    menu.append(label)
    const option=(title,action,selected)=>{
      const btn=document.createElement('button')
      btn.append(icon(selected?'check':'dot'),title)
      btn.onclick=action
      menu.append(btn)
    }
    option('デモ画像（2人）',()=>this.stop('pair'), !this.live&&this.mode==='pair')
    option('デモ画像（1人）',()=>this.stop('solo'), !this.live&&this.mode==='solo')
    let devices=[]
    try { devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput') } catch{}
    if(!devices.length) option('デフォルトのカメラ',()=>this.start(),false)
    devices.forEach((d,i)=>option(d.label||'カメラ '+(i+1),()=>this.start(d.deviceId),this.live && d.deviceId===this.device))
  }
}
