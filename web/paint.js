// Validate the untrusted VM result before it reaches the staging canvas.
const methods=new Set(('save restore beginPath closePath moveTo lineTo quadraticCurveTo bezierCurveTo '+
  'arc ellipse arcTo rect roundRect fillRect strokeRect clearRect rotate scale translate transform setTransform resetTransform').split(' '))
const numbers=new Set('lineWidth globalAlpha miterLimit shadowBlur shadowOffsetX shadowOffsetY lineDashOffset'.split(' '))
const strings=new Set('lineJoin lineCap shadowColor textAlign textBaseline font globalCompositeOperation'.split(' '))
const valid=n=>Number.isFinite(n)&&Math.abs(n)<=1e6
const text=(s,n=120)=> typeof s==='string'&&s.length<=n
const check=ok=>{ if(!ok) throw Error('描画命令の引数を確認してください') }
function style(ctx,v) {
  if(text(v)) return v
  check(Array.isArray(v?.coords)&&v.coords.every(valid)&&Array.isArray(v.stops)&&v.stops.length<=16)
  const n=v.kind==='linear'?4:6
  check(v.coords.length===n)
  const gradient=n===4?ctx.createLinearGradient(...v.coords):ctx.createRadialGradient(...v.coords)
  for(const [offset,color] of v.stops) {
    check(valid(offset)&&text(color))
    gradient.addColorStop(offset,color)
  }
  return gradient
}
function css(s) {
  check(text(s,180)&&/^(?:(?:saturate|contrast|invert|sepia|brightness|hue-rotate|grayscale|opacity)\(-?[\d.]+(?:deg|%)?\)\s*|blur\((?:[0-9]|1[0-6])px\)\s*){1,6}$/.test(s))
  return s
}
export function paint(ctx,source,faces,topology,json,sprite) {
  const list=JSON.parse(json)
  check(Array.isArray(list)&&list.length<=4800)
  if(typeof ctx.reset==='function')ctx.reset()
  else ctx.canvas.width=ctx.canvas.width
  ctx.drawImage(source,0,0)
  let fills=0, depth=0, meshes=0, effects=0, pathSize=0, work=0, segments=0
  // Bound repeated strokes of long paths and costly full-frame effects.
  const budget = n => { work+=n; check(work<=20000) }
  for(const entry of list) {
    check(Array.isArray(entry)&&entry.length<=10)
    const [op,...args]=entry
    const [a,b,c,d]=args
    if(methods.has(op)){
      const direction=op==='arc'?5:op==='ellipse'?7:-1
      for(const [i,value] of args.entries()){
        if(valid(value)||i===direction&&typeof value==='boolean')continue
        if(op==='roundRect'&&i===4&&Array.isArray(value)&&value.length>=1&&value.length<=4&&value.every(valid))continue
        throw Error('ctx.'+op+' の第'+(i+1)+'引数を確認してください')
      }
      if(op==='save')check(++depth<=64)
      if(op==='restore')check(--depth>=0)
      if(op==='beginPath')segments=0
      if(op.endsWith('To')||['arc','rect','ellipse','roundRect'].includes(op))segments++
      if(op.endsWith('Rect'))budget(8)
      ctx[op](...args)
    } else if(op==='=') {
      if(a==='fillStyle'||a==='strokeStyle')ctx[a]=style(ctx,b)
      else if(numbers.has(a)){check(valid(b));ctx[a]=a==='shadowBlur'?Math.min(24,b):b}
      else if(strings.has(a)){check(text(b));ctx[a]=b}
      else if(a==='filter'){check(++effects<=4);ctx.filter=b==='none'?b:css(b)}
      else throw Error('未対応の描画プロパティです')
    } else if(op==='stroke'||op==='fill'||op==='clip') {
      check(++fills<=500)
      const rule=[]
      if(op!=='stroke'&&['evenodd','nonzero'].includes(args.at(-1)))rule.push(args.pop())
      check(args.length<=1)
      if(!args.length){budget(segments+10);ctx[op](...rule)}
      else {
        check(text(a?.path,4096)&&(pathSize+=a.path.length)<32000)
        budget(a.path.length+10)
        ctx[op](new Path2D(a.path),...rule)
      }
    } else if(op==='fillText'||op==='strokeText') {
      check(text(a,256)&&valid(b)&&valid(c))
      budget(100+a.length)
      ctx[op](a,b,c)
    } else if(op==='sprite'){
      if(!sprite)throw Error('画像素材を追加してください')
      check((args.length===3||args.length===4)&&args.every(valid))
      const h=d??c*sprite.height/sprite.width
      check(c>0&&h>0&&c<=4096&&h<=4096)
      budget(240)
      ctx.drawImage(sprite,a-c/2,b-h/2,c,h)
    } else if(op==='mesh') {
      check(++meshes<=8&&Number.isInteger(a)&&faces[a]&&text(b)&&valid(c)&&valid(d))
      segments=topology.edges.length*2
      const p=faces[a].points
      ctx.save();ctx.strokeStyle=b;ctx.lineWidth=c;ctx.globalAlpha*=d
      ctx.beginPath()
      for(const [i,j] of topology.edges){ctx.moveTo(p[i].x,p[i].y);ctx.lineTo(p[j].x,p[j].y)}
      ctx.stroke();ctx.restore()
    } else if(op==='filter') {
      check(++effects<=4)
      ctx.save();ctx.resetTransform();ctx.filter=css(a);ctx.drawImage(source,0,0);ctx.restore()
    } else throw Error('未対応の描画命令です '+(text(op,48)?'ctx.'+op:''))
  }
}
