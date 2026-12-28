// Fresh state after the pose tests. Simulate every frame, even between snapshots,
// so a blink threshold, debounce, particle integration and cleanup can run.
export async function inspect(view,{draw,output,face,signal}) {
  const canvas=document.createElement('canvas')
  canvas.width=896
  canvas.height=672
  const ctx=canvas.getContext('2d')
  const {eyes,width}=face
  const unit=width/100
  function crop(x,y,w,h,span,offset){
    const sw=span*unit,sh=sw*h/w
    ctx.fillStyle='#242429'
    ctx.fillRect(x,y,w,h)
    ctx.drawImage(output,eyes.x-sw/2,eyes.y+offset*unit-sh/2,sw,sh,x,y,w,h)
  }
  const closeups={head:[155,-61],eyes:[160,0],face:[194,-16]}
  const times=[-3,0,4,8,13,21]
  const close=closeups[view]
  for(let i=-4;i<=(close?0:21);i++){
    signal.throwIfAborted()
    const active=i>=0&&i<(view==='blink'?4:12)
    const blink=Number(active&&view==='blink')
    const sample={...face,blinkLeft:blink,blinkRight:blink,
      smile:Number(active&&view==='smile'),mouthOpen:Number(active&&view==='mouth')}
    await draw([sample],4+i/30)
    if(close){
      if(i===0)crop(0,0,896,672,...close)
    }else{
      const k=times.indexOf(i)
      if(k<0)continue
      const x=Math.round(k%3*896/3)
      crop(x,k<3?0:336,Math.round((k%3+1)*896/3)-x,336,222,-26)
    }
  }
  return canvas.toDataURL('image/jpeg',.9)
}
