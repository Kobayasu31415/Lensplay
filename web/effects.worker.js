import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'
import wasmURL from '@jitl/quickjs-wasmfile-release-sync/wasm?url'
import guest from './guest.js?raw'

import {paint} from './paint.js'
let vm, render, deadline, topology, canvas
function unwrap(result) {
  if (!result.error) return result.value
  const err = result.error
  try {
    // Only request a string, never recursively marshal guest objects.
    throw Error(vm.getString(err).slice(0,200))
  } finally { err.dispose() }
}
async function install({ code, topology:geometry }) {
  topology=geometry
  const module = await newQuickJSWASMModuleFromVariant(newVariant(variant, {
    wasmBinary: async () => (await fetch(wasmURL)).arrayBuffer()
  }))
  vm=module.newContext()
  vm.runtime.setMemoryLimit(16*1024*1024)
  vm.runtime.setMaxStackSize(384*1024)
  vm.runtime.setInterruptHandler(()=>performance.now()>deadline)
  deadline=performance.now()+500
  const init=unwrap(vm.evalCode(guest))
  const paint=unwrap(vm.evalCode(
    '(function(ctx,face,faces,W,H,t,state,mesh,topology,filter,onFace,isFirst,individual,Path2D){\n"use strict"\n'+code+'\n})'
  ))
  const mesh=unwrap(vm.evalCode('('+JSON.stringify(topology)+')'))
  render=unwrap(vm.callFunction(init,vm.undefined,paint,mesh))
  init.dispose(); paint.dispose(); mesh.dispose()
  postMessage({ready:true})
}
self.onmessage=async ({data})=>{
  try {
    if('code' in data) return await install(data)
    deadline=performance.now()+90
    const {frame,...params}=data
    const input=vm.newString(JSON.stringify(params))
    try {
      const output=unwrap(vm.callFunction(render,vm.undefined,input))
      try {
        const json=vm.getString(output)
        if(json.length>240000) throw Error('描画データが大きすぎます')
        canvas??=new OffscreenCanvas(data.W,data.H)
        paint(canvas.getContext('2d'),frame,data.faces,topology,json)
        const result=canvas.transferToImageBitmap()
        postMessage({result},[result])
      } finally {output.dispose()}
    } finally {input.dispose();frame.close()}
  } catch(e) {
    postMessage({error:/interrupt/i.test(e.message)?'実行時間を超えました':e.message||'フィルターを実行できません'})
  }
}
