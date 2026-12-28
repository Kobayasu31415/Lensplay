import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'
import wasmURL from '@jitl/quickjs-wasmfile-release-sync/wasm?url'
import guest from './guest.js?raw'
import parts from './parts.js?raw'

async function install({ code, topology }) {
  const module = await newQuickJSWASMModuleFromVariant(newVariant(variant, {
    wasmBinary: async () => {
      for (let i=0;i<2;i++) {
        const response=await fetch(wasmURL,{cache:i?'reload':'default'})
        if(response.ok&&response.headers.get('content-type')?.includes('application/wasm'))
          return response.arrayBuffer()
      }
      throw Error('フィルターの読み込みに失敗しました')
    }
  }))
  const vm=module.newContext()
  function unwrap(result) {
    if (!result.error) return result.value
    const err = result.error
    try {
      // Only request a string, never recursively marshal guest objects.
      throw Error(vm.getString(err).slice(0,200))
    } finally { err.dispose() }
  }
  vm.runtime.setMemoryLimit(16*1024*1024)
  vm.runtime.setMaxStackSize(384*1024)
  let deadline=performance.now()+500
  vm.runtime.setInterruptHandler(()=>performance.now()>deadline)
  const init=unwrap(vm.evalCode(guest))
  const helpers=unwrap(vm.evalCode(parts))
  // A lexical parent keeps older filters that declare their own 'parts' valid.
  const paint=unwrap(vm.evalCode(
    '(parts=>function(ctx,face,faces,W,H,t,state,mesh,topology,filter,onFace,isFirst,individual,Path2D){\n"use strict"\n'+code+'\n})'
  ))
  const mesh=unwrap(vm.evalCode('('+JSON.stringify(topology)+')'))
  const render=unwrap(vm.callFunction(init,vm.undefined,paint,mesh,helpers))
  helpers.dispose(); init.dispose(); paint.dispose(); mesh.dispose()
  return data=>{
    deadline=performance.now()+90
    const input=vm.newString(JSON.stringify(data))
    try {
      const output=unwrap(vm.callFunction(render,vm.undefined,input))
      try {
        const json=vm.getString(output)
        if(json.length>240000) throw Error('描画データが大きすぎます')
        // Send only drawing instructions. No camera pixels or graphics surfaces
        // cross the worker boundary, including during the initial sample frame.
        return json
      } finally {output.dispose()}
    } finally {input.dispose()}
  }
}

function fail(e) {
  postMessage({error:/interrupt/i.test(e.message)?'実行時間を超えました':e.message||'フィルターを実行できません'})
}

// Each worker owns one VM. Only a successfully installed renderer may take frames.
async function start({data}) {
  if(data?.type!=='install')return
  self.removeEventListener('message',start)
  try {
    const draw=await install(data)
    self.addEventListener('message',({data:frame})=>{
      if(frame?.type!=='frame')return
      try {postMessage({json:draw(frame)})}
      catch(e){fail(e)}
    })
    postMessage({ready:true})
  } catch(e){fail(e)}
}
self.addEventListener('message',start)
