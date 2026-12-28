// Validate the untrusted VM result before it reaches an offscreen 2D canvas.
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
export function paint(ctx,source,faces,topology,json) {
  const list=JSON.parse(json)
  check(Array.isArray(list)&&list.length<=4800)
  ctx.reset()
  ctx.drawImage(source,0,0)
  let fills=0, depth=0, meshes=0, effects=0, pathSize=0
  for(const entry of list) {
    check(Array.isArray(entry)&&entry.length<=10)
    const [op,...args]=entry
    const [a,b,c,d]=args
    if(methods.has(op)){
      check(args.every(valid))
      if(op==='save')check(++depth<=64)
      if(op==='restore')check(--depth>=0)
      ctx[op](...args)
    } else if(op==='=') {
      if(a==='fillStyle'||a==='strokeStyle')ctx[a]=style(ctx,b)
      else if(numbers.has(a)){check(valid(b));ctx[a]=a==='shadowBlur'?Math.min(24,b):b}
      else if(strings.has(a)){check(text(b));ctx[a]=b}
      else if(a==='filter'){check(++effects<=4);ctx.filter=b==='none'?b:css(b)}
      else throw Error('未対応の描画プロパティです')
    } else if(op==='stroke'||op==='fill'||op==='clip') {
      check(++fills<=500)
      if(!args.length)ctx[op]()
      else {
        check(text(a?.path,4096)&&(pathSize+=a.path.length)<32000)
        ctx[op](new Path2D(a.path))
      }
    } else if(op==='fillText'||op==='strokeText') {
      check(text(a,256)&&valid(b)&&valid(c))
      ctx[op](a,b,c)
    } else if(op==='mesh') {
      check(++meshes<=8&&Number.isInteger(a)&&faces[a]&&text(b)&&valid(c)&&valid(d))
      const p=faces[a].points
      ctx.save();ctx.strokeStyle=b;ctx.lineWidth=c;ctx.globalAlpha*=d
      ctx.beginPath()
      for(const [i,j] of topology.edges){ctx.moveTo(p[i].x,p[i].y);ctx.lineTo(p[j].x,p[j].y)}
      ctx.stroke();ctx.restore()
    } else if(op==='filter') {
      check(++effects<=4)
      ctx.save();ctx.resetTransform();ctx.filter=css(a);ctx.drawImage(source,0,0);ctx.restore()
    } else throw Error('未対応の描画命令です')
  }
}
