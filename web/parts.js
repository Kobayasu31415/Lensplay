// Loaded as source into the same QuickJS realm as guest.js. No browser objects.
(function makeParts(ctx,face,t,onFace,Path2D,motion) {
  function fill(d,color) {
    ctx.fillStyle=color
    ctx.fill(new Path2D(d))
  }
  function stroke(d,color,width) {
    ctx.lineWidth=width
    ctx.strokeStyle=color
    ctx.stroke(new Path2D(d))
  }
  function shade(x,y,X,Y,...colors) {
    const g=ctx.createLinearGradient(x,y,X,Y)
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
    return g
  }
  function tint(color,amount) {
    if(!/^#[0-9a-f]{6}$/i.test(color))return color
    const rgb=parseInt(color.slice(1),16)
    return '#'+[16,8,0].map(shift=>{
      const n=(rgb>>shift)&255
      return Math.round(n+(amount<0?n:255-n)*amount).toString(16).padStart(2,'0')
    }).join('')
  }
  function at(o,anchor,draw) {
    onFace(o.anchor??anchor,()=>{
      if(o.x||o.y)ctx.translate(o.x||0,o.y||0)
      if(o.angle)ctx.rotate(o.angle)
      if(o.scale!=null)ctx.scale(o.scale,o.scale)
      if(o.opacity!=null)ctx.globalAlpha=o.opacity
      ctx.lineJoin='round'
      draw()
    })
  }
  function pair(o,anchor,draw) {
    for(const side of [-1,1]){
      if(o.side&&o.side!==side)continue
      at(o,anchor,()=>{
        ctx.scale(side,1)
        draw(side)
      })
    }
  }
  function catEars(o={}) {
    const {fur,inner,twitch=1}=o
    pair(o,'eyes',side=>{
      ctx.translate(36,-65)
      ctx.rotate(twitch*(.028*Math.sin(t*2+side)+.085*Math.sin(t*1.5+side)**30+.06*face.smile))
      ctx.translate(-36,65)
      const ear = "M 10 -73 Q 19 -85 33 -94 C 40 -99 52 -106 55 -104 C 60 -101 60 -80 59 -69 L 61 -72 Q 61 -64 58 -59 L 61 -61 Q 60 -55 54 -48 Q 38 -68 10 -73 Z"
      const inside = "M 20 -75 Q 34 -90 52 -98 Q 56 -88 53 -58 Q 39 -72 20 -75 Z"
      fill(ear,fur?shade(26,-98,50,-57,tint(fur,.2),fur,tint(fur,-.3),fur):shade(26,-98,50,-57,"#423443","#17141e","#100e16","#251d2b"))
      fill("M10 -73 Q18 -84 33 -94 Q49 -105 55 -104 Q40 -100 19 -76 L22 -82 Z",fur?tint(fur,.35):"#75657c")
      fill("M53 -104 Q58 -106 59 -81 L57 -85 L57 -78 Q56 -96 53 -104",fur?tint(fur,.55):"#96869c")
      fill("M17 -75 Q36 -94 53 -101 Q59 -88 54 -55 Q35 -72 17 -75",fur?tint(fur,-.45):"#110c17")
      fill(inside,inner?shade(44,-99,37,-64,tint(inner,-.45),inner,tint(inner,.45),tint(inner,-.18)):shade(44,-99,37,-64,"#853850","#ff93a9","#ffc0c6","#bb5375"))
      fill("M20 -75 Q34 -90 52 -98 Q54 -92 54 -85 L51 -93 Q37 -88 20 -75",inner?tint(inner,-.3):"#ae486b")
      fill("M51 -92 Q53 -83 51 -66 L49 -73 L46 -70 Q50 -81 51 -92",inner?tint(inner,-.08):"#fa809c")
      fill("M21 -75 Q30 -80 35 -85 L31 -80 L42 -85 L38 -79 L44 -81 Q42 -77 44 -73 L49 -78 L49 -67 Z",inner?tint(inner,.62):"#ffd7d8")
      fill("M13 -73 Q25 -79 34 -79 L30 -76 L41 -78 L39 -74 L47 -74 L45 -71 L51 -68 L54 -71 L55 -59 L58 -61 L56 -49 Q37 -69 13 -73",fur?shade(30,-79,29,-63,tint(fur,.88),tint(fur,.36),fur,tint(fur,-.15)):shade(30,-79,29,-63,"#ede1e5","#897180","#382834","#1b141f"))
      fill("M11 -73 Q22 -76 30 -74 L27 -72 L36 -72 L33 -71 Q42 -70 45 -66 L44 -69 L50 -63 L51 -67 Q55 -62 56 -48 L52 -53 L53 -49 Q40 -66 11 -73",fur?shade(38,-74,35,-58,tint(fur,.12),fur,"#19131a00"):shade(38,-74,35,-58,"#392936","#19141c","#19131a00"))
      fill("M18 -75 Q28 -88 40 -92 L29 -84 L34 -86 Z M55 -95 Q59 -83 56 -72 L56 -84 L55 -81 Z","#ffffff2b")
    })
  }
  function blush(o={}) {
    pair(o,'nose',()=>{
      const g=ctx.createRadialGradient(31,1,0,31,1,13)
      g.addColorStop(0,o.color||'#f9748880')
      g.addColorStop(1,'#ff6d7b00')
      ctx.fillStyle=g
      ctx.fillRect(17,-13,28,28)
    })
  }
  function whiskers(o={}) {
    const n=Math.min(6,Math.max(1,Math.round(o.count??3)))
    pair(o,'nose',()=>{
      for(let i=0;i<n;i++){
        const j=i-(n-1)/2
        const y=j*4.2+1,tip=64-3*j*j,end=j*15+1.7
        const d="M17 "+y+" Q38 "+(y*2-3)+" "+tip+" "+end+" Q38 "+(y*2+.4)+" 17 "+(y+1)+" Z"
        ctx.save()
        ctx.translate(0,.65)
        fill(d,"#48233366")
        ctx.restore()
        fill(d,o.color||shade(17,0,tip,0,"#fffaf6aa","#fffbf3","#fffefeac"))
      }
      if(o.dots!==false)for(const [x,y] of [[10,2],[14,-1],[13,5]]){
        ctx.beginPath()
        ctx.arc(x,y,.85,0,7)
        ctx.fillStyle="#6e3645bf"
        ctx.fill()
      }
    })
  }
  function catNose(o={}) {
    at(o,'nose',()=>{
      const c=o.color
      fill("M-7 -2 C-7 -6 7 -6 7 -2 Q7 1 0 5 Q-7 1 -7 -2",c?shade(0,-5,0,4,tint(c,.5),c,tint(c,-.4)):shade(0,-5,0,4,"#ffccd3","#f7899c","#a74960"))
      fill("M-5 -2 Q-4 -4 0 -3 Q-3 -2 -4 -1 Z","#fff5ef")
      fill("M-6 0 Q-4 -1 -3 2 Z M6 0 Q4 -1 3 2 Z",c?tint(c,-.45):"#a1485a")
    })
  }
  function glasses(o={}) {
    const {frame='#211b2c',lens='#9275f06b',round=false}=o
    const rim=round?'M-19 0 A19 19 0 1 0 19 0 A19 19 0 1 0 -19 0Z':
      'M-18 -9 C-15 -16 9 -16 20 -12 Q21 12 8 14 C-9 18 -19 10 -18 -9Z'
    at(o,'eyes',()=>{
      const unit=face.eyeDistance/face.width*100/44
      ctx.scale(unit,unit)
      stroke('M-6 -3 Q0 -7 6 -3',frame,2.8)
      for(const side of [-1,1]){
        ctx.save()
        ctx.scale(side,1)
        ctx.translate(22,0)
        stroke('M16 -7 L27 -9',frame,3.2)
        fill(rim,lens)
        fill(rim,shade(0,-14,0,15,'#24123c66','#31276c0c','#fff0dd52'))
        ctx.clip(new Path2D(rim))
        fill('M-14 -20 L-8 -20 L8 17 L3 17Z M-5 -20 L-3 -20 L13 17 L11 17Z','#ffffff38')
        ctx.restore()
        ctx.save()
        ctx.scale(side,1)
        ctx.translate(22,0)
        stroke(rim,frame,2.8)
        stroke(round?'M-13 -13 Q0 -24 13 -13':'M-13 -12 Q2 -16 16 -12',tint(frame,.4),.8)
        fill('M14 -8 h3 v1.5 h-3Z','#ffedc2')
        ctx.restore()
      }
    })
  }
  function bunnyEars(o={}) {
    pair(o,'eyes',side=>{
      ctx.translate(30,-61)
      ctx.scale(1,.91)
      ctx.rotate(.2+.07*Math.sin(2*t+side)+.15*face.smile)
      const fur=o.fur||'#fff8fa',inner=o.inner||'#ff9ab3'
      const d='M-13 0 C-27 -85 19 -96 15 -27 Q14 -10 11 3 Q-2 -3 -13 0Z'
      stroke(d,tint(fur,-.4),2)
      fill(d,shade(-14,0,14,0,tint(fur,-.15),fur,tint(fur,-.09)))
      fill('M-8 -7 C-17 -71 14 -82 8 -25 L6 -5Z',shade(0,-61,0,-5,tint(inner,-.2),inner,tint(inner,.6)))
      fill('M-7 -15 L-3 -10 L0 -16 L5 -9 L9 -12 L9 -4 L-8 -4Z',fur)
    })
  }
  function glint(x,y,size) {
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(size,size)
    fill('M0 -1 Q.09 -.08 .8 0 Q.09 .08 0 1 Q-.09 .08 -.8 0 Q-.09 -.08 0 -1Z','#ffffffee')
    ctx.restore()
  }
  function gem(o,heart) {
    const c=o.color||(heart?'#ff477b':'#ffbb28')
    at(o,'forehead',()=>{
      const d=heart?'M0 8 C-19 -3 -6 -13 0 -6 C6 -13 19 -3 0 8Z':
        'M0 -10 L2.8 -3.2 L10 -3 L4.3 1.7 L6.2 8.5 L0 4.4 L-6.2 8.5 L-4.3 1.7 L-10 -3 L-2.8 -3.2Z'
      stroke(d,tint(c,-.46),1.8)
      fill(d,shade(-4,-9,3,8,tint(c,.92),c,tint(c,-.18),tint(c,.55)))
      stroke(d,tint(c,.63),.7)
      fill(heart?'M-6 -2 Q-5 -7 -2 -5 Q-5 -4 -6 -2Z':'M0 -9 L0 0 L-2.6 -3 L-9 -3 L-3 0 L-5.5 8 L0 0 L9 -3 L3 -3Z','#fff9ec78')
      glint(heart?-5:3,-4,2+Math.sin(t*3))
    })
  }
  function sparkle(o={}) {
    at(o,'forehead',()=>{
      const glow=ctx.createRadialGradient(0,0,0,0,0,11)
      glow.addColorStop(0,o.color||'#ffd280')
      glow.addColorStop(1,'#ffffff00')
      ctx.fillStyle=glow
      ctx.fillRect(-11,-11,22,22)
      glint(0,0,7+2*Math.sin(t*4))
    })
  }
  function crown(o={}) {
    at(o,'eyes',()=>{
      ctx.translate(0,-69)
      const gold=o.color||'#ffbf37'
      const d='M-37 5 L-43 -23 L-21 -11 L0 -34 L21 -11 L43 -23 L37 5 Q0 -3 -37 5Z'
      stroke(d,tint(gold,-.48),2.8)
      fill(d,shade(-36,-13,36,-6,tint(gold,-.27),gold,'#fff5be',gold,tint(gold,-.25)))
      fill('M-21 -11 L0 -34 L0 -4Z M21 -11 L43 -23 L33 -5Z','#fffbe591')
      stroke('M-37 1 Q0 -7 37 1',tint(gold,-.38),1.6)
      const stone=o.jewel||'#e14670'
      const cut='M0 -26 L7 -16 L0 -7 L-7 -16Z'
      stroke(cut,'#fff6d8',2.4)
      fill(cut,shade(0,-26,0,-6,tint(stone,.7),stone,tint(stone,-.43)))
      fill('M0 -26 L0 -7 L-7 -16Z','#ffffff58')
      glint(-3,-20,3)
      for(const side of [-1,1])glint(side*42,-22,4+2*Math.sin(t*3+side))
    })
  }
  function halo(o={}) {
    at(o,'eyes',()=>{
      ctx.translate(0,-97+2*Math.sin(2*t))
      const d='M-45 0 A45 9 0 1 0 45 0 A45 9 0 1 0 -45 0Z'
      ctx.shadowBlur=12
      ctx.shadowColor=o.color||'#ffbd20'
      stroke(d,o.color||'#ffcb3c',4)
      stroke(d,'#fffde2',1.8)
      glint(34,-6,6)
    })
  }
  // Capture in camera coordinates once. Reopening or turning the head must
  // not move particles already in flight. Keep separate queues per face.
  function fall({from='bothEyes',trigger='blink',size=17,count=1,x=0,y=5,spin=1},draw) {
    if(!face)return
    const key=trigger+':'+from
    if(!motion.has(key))motion.set(key,{ready:true,drops:[]})
    const track=motion.get(key)
    const level=trigger==='smile'?face.smile:trigger==='mouth'?face.mouthOpen:
      (face.blinkLeft+face.blinkRight)/2
    if(level<.28)track.ready=true
    if(level>.55&&track.ready){
      track.ready=false
      const anchors=from==='bothEyes'?[face.leftEye,face.rightEye]:[face[from]]
      const u=face.width/100,c=Math.cos(face.angle),s=Math.sin(face.angle)
      for(const [i,p] of anchors.entries()){
        if(!Number.isFinite(p?.x))throw Error('parts.fall の from を確認してください')
        const side=anchors.length===1?0:i?1:-1
        for(let j=0;j<Math.min(3,count);j++){
          track.drops.push({t:t+.095*j,u,side,j,x:p.x+u*(x*c-y*s),y:p.y+u*(x*s+y*c)})
        }
      }
    }
    track.drops=track.drops.filter(p=>t-p.t<.85).slice(-12)
    for(const p of track.drops){
      const age=t-p.t
      if(age<0)continue
      const drift=p.side? p.side*(22+12*p.j) : [0,-28,28][p.j]
      const scale=p.u*size/100*Math.min(1,.6+age*5)
      ctx.save()
      ctx.translate(p.x+p.u*drift*age,p.y+p.u*age*(28+210*age))
      ctx.rotate((drift<0?-1:1)*spin*age*1.7)
      ctx.scale(scale,scale)
      ctx.globalAlpha=Math.min(1,(.85-age)*8)
      draw(age)
      ctx.restore()
    }
  }
  return {fall,catEars,catNose,whiskers,blush,glasses,bunnyEars,star:o=>gem(o||{},false),heart:o=>gem(o||{},true),sparkle,crown,halo}
})
