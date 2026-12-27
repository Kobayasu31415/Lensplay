// Standalone worker. A complete scene is compiled before replacing the last
// good one. Only visible geometry and a single camera bitmap cross each frame.
'use strict'
let topology, image, camera, layer, start, base, assignments, epoch, current
const programs = new Map(), states = new Map()
const send = self.postMessage.bind(self)
function report(error) {
  const line = Number(/lensplay-filter\.js:(\d+)/.exec(error?.stack || '')?.[1]) - 3
  send({ type:'error', program:current, line:line>0 ? line : 0, message:String(error?.message ?? error).slice(0,350) })
}
function install(data) {
  topology=data.topology
  base=data.scene.base
  assignments=new Map(data.scene.assignments)
  for(const [id,code] of data.scene.programs) {
    current=id
    const fn=new Function('ctx','face','W','H','t','state','mesh','topology','filter','camera','onFace',
      'faces','isFirst','individual',
      '"use strict"; {\n'+code+'\n}\n//# sourceURL=lensplay-filter.js')
    programs.set(id,fn)
  }
  send({type:'ready'})
}

function drawPerson(ctx,face,faces,isFirst,individual,time,W,H) {
  const id=face?.id||0
  const draw=programs.get(current)
  if (!draw) return
  if(!states.has(id))states.set(id,{value:Object.create(null)})
  const record=states.get(id)
  record.last=time
  function mesh(color = '#65ffd3', lineWidth = 1, alpha = .6) {
    if (!face) return
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
    ctx.globalAlpha *= alpha
    ctx.beginPath()
    for (const [a, b] of topology.edges) {
      const p = face.points[a], q = face.points[b]
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
    }
    ctx.stroke()
    ctx.restore()
  }
  function filter(css) {
    if(!isFirst && !individual)return
    ctx.save()
    ctx.resetTransform()
    ctx.filter = css
    ctx.drawImage(camera, 0, 0)
    ctx.restore()
  }
  function onFace(anchor, paint) {
    if (!face) return
    const p = typeof anchor === 'string' ? face[anchor] : anchor
    if (!p || !Number.isFinite(p.x)) throw Error('onFace の基準点を確認してください')
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(face.angle)
    ctx.scale(face.width / 100, face.width / 100)
    try { paint(ctx) } finally { ctx.restore() }
  }
  draw(ctx,face,W,H,(time-start)/1000,record.value,mesh,topology,filter,camera,onFace,faces,isFirst,individual)
}

// Isolate whole-frame color effects on individual assignments. The offscreen
// mask also covers ears and cheek decorations, but fades outside the head.
// The shared "all" mode keeps the entire canvas available for global artwork.
function composite(ctx,face,faces) {
  const paint=layer.getContext('2d')
  paint.save()
  paint.resetTransform()
  paint.globalAlpha=1
  paint.filter='none'
  paint.shadowColor='transparent'
  paint.globalCompositeOperation='destination-in'
  paint.translate(face.center.x,face.center.y)
  paint.rotate(face.angle)
  const w=Math.max(1,face.width), h=Math.max(1,face.height)
  paint.translate(0,-h*.20)
  paint.scale(w*1.18,h*1.40)
  const fade=paint.createRadialGradient(0,0,0,0,0,1)
  fade.addColorStop(0,'#fff')
  fade.addColorStop(.67,'#fff')
  fade.addColorStop(1,'#fff0')
  paint.fillStyle=fade
  // Include the transparent area beyond the gradient's last stop.
  const r=3*(layer.width+layer.height)/Math.min(w,h)
  paint.fillRect(-r,-r,2*r,2*r)
  paint.resetTransform()
  // Protect a neighbour's face if the two masks intersect.
  paint.globalCompositeOperation='destination-out'
  for(const other of faces){
    if(other.id===face.id)continue
    const margin=Math.max(1,other.width*.60)
    const x=other.center.x,y=other.center.y
    const hole=paint.createRadialGradient(x,y,margin*.55,x,y,margin)
    hole.addColorStop(0,'#fff')
    hole.addColorStop(1,'#fff0')
    paint.fillStyle=hole
    paint.fillRect(x-margin,y-margin,2*margin,2*margin)
  }
  paint.restore()
  ctx.drawImage(layer,0,0)
}

self.onmessage=({data})=>{
  try {
    if(data.type==='install') return install(data)
    const {frame,faces,time}=data
    if(epoch!==data.session) {
      epoch=data.session
      states.clear()
      start=time
    }
    const W=frame.width,H=frame.height
    if(image?.width!==W || image?.height!==H) {
      camera=new OffscreenCanvas(W,H)
      image=new OffscreenCanvas(W,H)
      layer=new OffscreenCanvas(W,H)
    }
    const input=camera.getContext('2d')
    input.reset()
    input.drawImage(frame,0,0)
    frame.close()
    const ctx=image.getContext('2d')
    ctx.reset()
    ctx.drawImage(camera,0,0)
    start??=time
    for(const [id,record] of states) if(time-record.last>3100)states.delete(id)
    const personal = faces.some(f=>assignments.has(f.id))
    const subjects = faces.length ? faces : [null]
    for(let i=0;i<subjects.length;i++) {
      const face=subjects[i]
      current=assignments.has(face?.id) ? assignments.get(face.id) : base
      if(current===null)continue
      if(personal && face) {
        const paint=layer.getContext('2d')
        paint.reset()
        paint.drawImage(camera,0,0)
        paint.save()
        drawPerson(paint,face,faces,i===0,true,time,W,H)
        paint.restore()
        composite(ctx,face,faces)
      } else {
        ctx.save()
        ctx.beginPath()
        drawPerson(ctx,face,faces,i===0,personal,time,W,H)
        ctx.restore()
      }
    }
    const output=image.transferToImageBitmap()
    send({type:'image',output},[output])
  } catch(error){ report(error) }
}
