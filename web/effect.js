import {loadSprite} from './sprite.js'
import {topology} from '../src/tracking.js'
import {paint} from './paint.js'
import {fixture} from './test-face.js'

export const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1
export const W=mobile?640:800,H=mobile?480:600
export const buffer=()=>Object.assign(document.createElement('canvas'),{width:W,height:H})

const sample=fixture(W,H).face

export class Effect {
  constructor(code,error,asset) {
    this.asset=asset
    this.error=error
    this.code=code
    this.worker=new Worker(new URL('./effects.worker.js',import.meta.url),{type:'module'})
    this.ready=new Promise((resolve,reject)=>{this.check=resolve;this.reject=reject})
    this.worker.onmessage=({data})=>{
      if(this.done)return
      if(data.error)return this.fail(data.error)
      if(data.ready)return this.submit(buffer(),[sample],-1)
      clearTimeout(this.timer)
      this.busy=false
      try {
        // The input is held until this reply. Never expose a half-painted frame
        // or the unfiltered staging buffer to captureStream.
        if(this.check){
          const trial=buffer()
          paint(trial.getContext('2d'),this.source,this.faces,topology,data.json,this.sprite)
          this.check()
          this.check=null
        } else this.present?.(this.source,this.faces,data.json,this.version)
      } catch(e){this.fail(e.message)}
      finally {this.source=null;this.faces=null}
    }
    this.worker.onerror=e=>this.fail(e.message||'描画を開始できませんでした')
    this.worker.onmessageerror=()=>this.fail('描画データを受け取れませんでした')
    this.timer=setTimeout(()=>this.fail('描画の準備に時間がかかっています'),12000)
    const install=()=>{if(!this.done)this.worker.postMessage({type:'install',code,topology})}
    if(asset)loadSprite(asset).then(sprite=>{this.sprite=sprite;install()},e=>this.fail(e.message))
    else install()
  }
  submit(source,faces,version,t=performance.now()/1000) {
    if(this.busy||this.done)return
    this.version=version
    this.source=source
    this.faces=faces
    this.busy=true
    clearTimeout(this.timer)
    this.timer=setTimeout(()=>this.fail('描画時間を超えました'),1800)
    try {
      this.worker.postMessage({type:'frame',faces,W:source.width,H:source.height,t})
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
    this.busy=false
    this.source=null
    this.faces=null
    this.worker.terminate()
    if(this.check)this.reject(reason)
  }
}
