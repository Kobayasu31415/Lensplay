import { topology } from './tracking.js'
import { parse } from 'acorn'

// Trial a new program on a real frame. While it starts or if it fails,
// the active program keeps rendering. A stalled worker can be discarded.
export class Renderer {
  constructor(canvas, status) {
    this.output = canvas.getContext('2d', {alpha: false})
    this.status = status
    this.enabled = true
    this.generation = 0
    this.session = 0
  }
  stop(slot) {
    if (!slot) return
    clearTimeout(slot.timeout)
    slot.worker.terminate()
    if (slot === this.active) this.active = null
    if (slot === this.trial) this.trial = null
  }
  clear() {
    this.stop(this.trial)
    this.stop(this.active)
  }
  compile(code, scene) {
    this.stop(this.trial)
    const slot = { code, worker: new Worker('/filter-worker.js'), ready: false }
    this.trial = slot
    this.status('pending', code, '', 0, false, scene.focus)
    const fail = (message, line = 0, program=scene.focus) => {
      if (slot !== this.active && slot !== this.trial) return
      if (!slot.ready && code.length < 150000) {
        try { parse(code, { ecmaVersion: 'latest', allowReturnOutsideFunction: true }) }
        catch (e) { line = e.loc?.line || 0 }
      }
      this.stop(slot)
      this.status('error', code, message, line, !!this.active, program)
    }
    slot.fail = fail
    slot.worker.onerror = e => fail(e.message || '描画を開始できませんでした')
    slot.worker.onmessage = ({data}) => {
      if (slot !== this.trial && slot !== this.active) return
      if (data?.type === 'error') return fail(String(data.message).slice(0,350), Number(data.line) || 0, data.program)
      if (data?.type === 'ready' && !slot.ready) {
        clearTimeout(slot.timeout)
        slot.ready = true
      }
      if (data?.type !== 'image' || !(data.output instanceof ImageBitmap) || !slot.busy) return
      clearTimeout(slot.timeout)
      slot.busy = false
      const bitmap = data.output
      if (slot.generation === this.generation) {
        if (slot === this.trial) {
          this.stop(this.active)
          this.active = slot
          this.trial = null
          this.status('success', code, '', 0, false, scene.focus)
        }
        if (this.enabled) this.output.drawImage(bitmap, 0, 0)
      }
      bitmap.close()
    }
    slot.timeout = setTimeout(() => fail('コードの準備がタイムアウトしました'), 3000)
    slot.worker.postMessage({ type:'install', scene, topology })
  }
  draw(source, faces, time) {
    if (!this.enabled || !this.active) this.output.drawImage(source, 0, 0)
    for (const slot of [this.active, this.trial]) {
      if (!slot?.ready || slot.busy || (!this.enabled && slot === this.active)) continue
      slot.busy = true
      slot.generation = this.generation
      slot.timeout = setTimeout(() => slot.fail('処理に時間がかかりすぎたため停止しました。ループを確認してください。'), 1500)
      createImageBitmap(source).then(frame => {
        if ((slot !== this.trial && slot !== this.active) || slot.generation!==this.generation) {
          clearTimeout(slot.timeout); slot.busy=false; frame.close(); return
        }
        slot.worker.postMessage({ type: 'frame', frame, faces, time, session:this.session }, [frame])
      }).catch(e => slot.fail(e.message))
    }
  }
}
