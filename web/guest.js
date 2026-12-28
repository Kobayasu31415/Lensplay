// This file is loaded as text into QuickJS, never run in the browser realm.
// It records a drawing command list. No native handles cross the VM boundary.
(function install(build, topology, makeParts) {
  let states = new Map()
  const motion = new WeakMap()
  let commands, values, stack
  const put = (...args) => {
    if (commands.length >= 4800) throw Error('描画命令が多すぎます')
    commands.push(args)
  }
  class Path2D {
    constructor(path) { this.path = String(path) }
  }
  function gradient(kind, coords) {
    return { kind, coords, stops:[], addColorStop(...stop) { this.stops.push(stop) } }
  }
  const ctx = new Proxy({
    createLinearGradient(...a) {return gradient('linear',a)},
    createRadialGradient(...a) {return gradient('radial',a)},
    save() { stack.push({...values}); put('save') },
    restore() { if(stack.length) { values=stack.pop(); put('restore') } }
  }, {
    get(target,k) {
      if(Object.hasOwn(target,k))return target[k]
      if(Object.hasOwn(values,k))return values[k]
      return (...args)=>put(k,...args)
    },
    set(_,k,v) {values[k]=v; put('=',k,v); return true}
  })
  return function render(input) {
    const {faces,W,H,t} = JSON.parse(input)
    commands=[]
    const current = new Map()
    for (const [i, face] of (faces.length?faces:[null]).entries()) {
      const id=face?.id || 0
      const state=states.get(id) || Object.create(null)
      current.set(id,state)
      values={fillStyle:'#000000',strokeStyle:'#000000',lineWidth:1,globalAlpha:1}
      stack=[]
      ctx.save()
      ctx.beginPath()
      const mesh=(color='#69ffda',width=1,opacity=.65)=>{ if(face)put('mesh',i,color,width,opacity) }
      const filter=css=>{ if(!i)put('filter',css) }
      function onFace(anchor,fn) {
        if(!face)return
        const p=typeof anchor==='string'?face[anchor]:anchor
        if(!Number.isFinite(p?.x))throw Error('基準点を確認してください')
        ctx.save()
        ctx.translate(p.x,p.y)
        ctx.rotate(face.angle)
        ctx.scale(face.width/100,face.width/100)
        fn(ctx)
        ctx.restore()
      }
      if(!motion.has(state))motion.set(state,new Map())
      const paint=build(makeParts(ctx,face,t,onFace,Path2D,motion.get(state)))
      paint(ctx,face,faces,W,H,t,state,mesh,topology,filter,onFace,i===0,false,Path2D)
      while(stack.length)ctx.restore()
    }
    states=current
    return JSON.stringify(commands)
  }
})
