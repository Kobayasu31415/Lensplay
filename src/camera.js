import {createTracker} from './tracking.js'
import {icon} from './art.js'

const $ = sel => document.querySelector(sel)
const FRAME_TIMEOUT = 10000

// What to show in place of the picture when the camera cannot open.
function explain(error) {
  switch (error.name) {
    case 'NotAllowedError': return ['カメラの使用が許可されていません',
      'Mac の「システム設定」→「プライバシーとセキュリティ」→「カメラ」で Lensplay をオンにしてから、もう一度試してください。変わらないときは Lensplay を開き直してください。']
    case 'RestrictedError': return ['この Mac ではカメラの使用が制限されています',
      'スクリーンタイムや管理者の設定で禁止されています。設定を管理している人に確認してください。']
    case 'NotFoundError': return ['カメラが見つかりません',
      'カメラがつながっているか確認してから、もう一度試してください。']
    case 'OverconstrainedError': return ['選んだカメラが見つかりません',
      '接続を確認するか、右上のメニューから別のカメラを選んでください。']
    case 'NoFramesError': return ['カメラから映像が届きません',
      'MacBook のふたが閉じていないか、カメラの電源や接続を確認してから、もう一度試してください。']
    case 'NotReadableError': case 'AbortError': return ['カメラを開始できませんでした',
      'ほかのアプリがカメラを使っている可能性があります。終了してから、もう一度試してください。']
    default: return ['カメラを開始できませんでした', '原因を特定できませんでした（'+error.name+'）。もう一度試すか、Lensplay を開き直してください。']
  }
}
const failure = name => Object.assign(new Error(name), {name})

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
    this.video = document.createElement('video')
    this.video.muted = true
    this.video.playsInline = true
    this.flip = true
    this.live = false
    this.stamp = 0
    this.frames = 0
    this.last = 0
    this.busy = false
    this.alert = $('#cameraAlert')
    this.alert.querySelector('button').onclick = () => this.alert.hidden = true
    $('#mirror').onclick = () => {
      this.flip = !this.flip
      this.invalidate()
    }
    $('#cameraToggle').onclick = () => this.live ? this.stop() : this.start(this.device)
    $('#cameraState button').onclick = () => this.start(this.device)
    this.size = new ResizeObserver(()=>this.invalidate())
    this.size.observe($('#stage'))
    this.setup()
  }
  resetPeople(){
    this.tracker?.reset()
    this.renderer.session++
    this.tracks=[]
    this.faces=[]
    this.onChangeSource?.()
  }
  async setup() {
    this.invalidate()
    requestAnimationFrame(t=>this.frame(t))
    this.start()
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
    const src = this.video
    const w = this.raw.width, h = this.raw.height
    if (!this.live) {
      // A new program is only accepted after it draws a frame. Let edits run on
      // a blank one, hidden behind the message, while there is no picture.
      if (!this.busy && this.renderer.trial) {
        this.source.getContext('2d',{alpha:false}).fillRect(0,0,w,h)
        this.renderer.draw(this.source,[],now)
      }
      return
    }
    if (this.dirty || this.lastVideoTime !== src.currentTime) {
      const sw = src.videoWidth, sh = src.videoHeight
      if (!(sw && sh)) return
      const scale = Math.max(w/sw,h/sh)
      const context = this.raw.getContext('2d',{alpha:false})
      context.drawImage(src,(w-sw*scale)/2,(h-sh*scale)/2,sw*scale,sh*scale)
      if (this.tracker) {
        try {
          this.faces = this.tracker.detect(this.raw,now,w,h,this.flip,{scaleX:sw*scale/w, scaleY:sh*scale/h})
          this.tracks = this.tracker.tracks
        } catch(e) {console.error(e); this.trackingError()}
      }
      const source = this.source.getContext('2d',{alpha:false})
      source.setTransform(this.flip?-1:1,0,0,1,this.flip?w:0,0)
      source.drawImage(this.raw,0,0)
      source.resetTransform()
      this.dirty=false
      this.lastVideoTime = src.currentTime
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
      $('#stats').textContent = fps + ' FPS'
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
    $('.cameraGroup').classList.toggle('running',this.live)
    $('#stage').classList.toggle('streaming',this.live)
    $('#shutter').disabled = !this.live
    const [title, detail] = this.busy ? ['カメラに接続しています', this.asking ? 'macOS の確認画面で、カメラの使用を許可してください。' : ''] :
      this.reason || ['カメラを停止しています', '']
    const panel = $('#cameraState')
    panel.hidden = this.live
    panel.querySelector('h2').textContent = title
    panel.querySelector('p').textContent = detail
    const button = panel.querySelector('button')
    button.hidden = this.busy
    button.textContent = this.reason ? 'もう一度試す' : 'カメラを開始'
  }
  // macOS answers for the app as a whole, before any device is opened.
  async permit() {
    const bridge = window.lensplay
    if (!bridge) return
    let access = await bridge.cameraAccess()
    if (access === 'not-determined') {
      this.asking = true
      this.update()
      try { access = await bridge.askCameraAccess() ? 'granted' : 'denied' }
      finally { this.asking = false; this.update() }
    }
    if (access === 'denied') throw failure('NotAllowedError')
    if (access === 'restricted') throw failure('RestrictedError')
  }
  async play() {
    let timer
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(failure('NoFramesError')), FRAME_TIMEOUT) })
    try { await Promise.race([this.video.play(), late]) }
    finally { clearTimeout(timer) }
  }
  async start(deviceId) {
    if (this.busy) return
    const old = this.live ? this.video.srcObject : null
    this.busy = true
    this.live = false
    this.reason = null
    this.alert.hidden = true
    this.update()
    let stream
    try {
      await this.permit()
      const video={width:{ideal:1280},height:{ideal:960},frameRate:{ideal:30}}
      if(deviceId) video.deviceId={exact:deviceId}
      stream=await navigator.mediaDevices.getUserMedia({video,audio:false})
      this.video.srcObject = stream
      await this.play()
      old?.getTracks().forEach(track=>track.stop())
      const track = stream.getVideoTracks()[0]
      this.device = track.getSettings().deviceId
      this.live = true
      this.resetPeople()
      track.onended = () => {
        if (this.video.srcObject !== stream) return
        this.device = null
        this.stop(['カメラの接続が切れました', 'カメラの接続を確認してから、もう一度試してください。'])
      }
    } catch(e) {
      console.warn('Camera unavailable:', e.name, e.message)
      stream?.getTracks().forEach(track=>track.stop())
      const reason = explain(e)
      // Switching failed: go back to the camera that was already running.
      if (old?.active) {
        if (this.video.srcObject !== old) this.video.srcObject = old
        this.live = await this.play().then(()=>true,()=>false)
      }
      if (this.live) this.warn(reason.join('。'))
      else {
        old?.getTracks().forEach(track=>track.stop())
        this.video.srcObject = null
        this.device = null
        this.reason = reason
        if (old) this.resetPeople()
      }
    } finally {
      this.busy=false
      this.update()
      this.invalidate()
    }
  }
  stop(reason=null) {
    const changed=!!this.video.srcObject
    this.live=false
    this.reason=reason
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
    menu.append(label)
    let devices=[]
    try { devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput') } catch{}
    label.textContent=devices.length ? 'カメラ' : 'カメラが見つかりません'
    devices.forEach((d,i)=>{
      const btn=document.createElement('button')
      btn.append(icon(this.live && d.deviceId===this.device?'check':'dot'),d.label||'カメラ '+(i+1))
      btn.onclick=()=>this.start(d.deviceId)
      menu.append(btn)
    })
  }
}
