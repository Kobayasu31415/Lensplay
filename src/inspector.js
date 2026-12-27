// Draw landmarks in a separate transparent layer, so they never enter an export.
export function addInspector(camera, toast) {
  const layer = document.querySelector('#points')
  const hint = document.querySelector('#pointHint')
  const toggle = document.querySelector('#inspect')
  const ctx = layer.getContext('2d')
  let mouse, frame, hover
  function track(event) {
    const rect = layer.getBoundingClientRect()
    mouse = {x:event.clientX-rect.left,y:event.clientY-rect.top}
  }
  function paint() {
    const {clientWidth:w,clientHeight:h} = layer
    const dpr = devicePixelRatio
    if(layer.width!==w*dpr || layer.height!==h*dpr) {
      layer.width=w*dpr
      layer.height=h*dpr
    }
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,w,h)
    ctx.fillStyle='#09090d45'
    ctx.fillRect(0,0,w,h)
    const faces=camera.faces ?? []
    let nearestSquared=36*36
    hover=null
    if(faces.length) {
      const scaleX=w/camera.view.width,scaleY=h/camera.view.height
      ctx.fillStyle='#edffe1ec'
      ctx.strokeStyle='#12131790'
      ctx.lineWidth=.8
      ctx.beginPath()
      for (const face of faces) {
        for (let i=0; i<face.points.length; i++) {
          const p=face.points[i], x=p.x*scaleX, y=p.y*scaleY
          ctx.moveTo(x+1.6,y)
          ctx.arc(x,y,1.6,0,2*Math.PI)
          if (!mouse) continue
          const dist=(x-mouse.x)**2+(y-mouse.y)**2
          if(dist<nearestSquared) {
            hover={id:face.id,index:i,x,y}
            nearestSquared=dist
          }
        }
      }
      ctx.fill()
      ctx.stroke()
      if (hover) {
        const {x,y,id,index}=hover
        ctx.strokeStyle='#0a1212'
        ctx.fillStyle='#c2fa73'
        ctx.lineWidth=1.4
        ctx.beginPath()
        ctx.arc(x,y,5,0,Math.PI*2)
        ctx.fill()
        ctx.stroke()
        const text='#'+id+'  face.points['+index+']'
        ctx.font='bold 12px Menlo,monospace'
        const width=ctx.measureText(text).width+20
        const left=Math.min(w-width-5,Math.max(5,x-width/2)),top=y>100?y-44:y+14
        ctx.beginPath()
        ctx.roundRect(left,top,width,27,7)
        ctx.fillStyle='#101315ee'
        ctx.fill()
        ctx.fillStyle='#c2fa73'
        ctx.fillText(text,left+10,top+18)
      }
    }
    const text=!faces.length?'顔を探しています':faces.length>1?'顔を選んで点のコードをコピー':'点をクリックしてコードをコピー'
    if(text!==hint.textContent)hint.textContent=text
    frame=requestAnimationFrame(paint)
  }
  toggle.onclick=()=>{
    const enabled=layer.hidden
    layer.hidden=hint.hidden=!enabled
    toggle.setAttribute('aria-pressed',enabled)
    mouse=null
    cancelAnimationFrame(frame)
    if(enabled)paint()
  }
  layer.onpointermove=track
  layer.onpointerleave=()=>{mouse=null}
  layer.onclick=async(event)=>{
    track(event)
    cancelAnimationFrame(frame)
    paint()
    if(!hover)return
    const key='face.points['+hover.index+']'
    if(camera.faces.length>1)camera.selectPerson(hover.id)
    try {await navigator.clipboard.writeText(key);toast(key+' をコピーしました。face は描画中の人物を指します。')}
    catch {toast(key+' をコードに入力してください')}
  }
}
