// This module only accepts fixed fixture coordinates, never a camera or a video.
import portrait from './test-face.jpg'
import landmarks from './test-face.json'
import {makeFace} from '../src/tracking.js'

let image
export async function loadPortrait() {
  if(!image) {
    image=new Image()
    image.src=portrait
  }
  try {await image.decode();return image}
  catch {image=null;throw Error('テスト画像を読み込めません。再読み込みしてください')}
}

// Apply the same transform to the photograph and its measured MediaPipe points.
// Expression controls are simulated without changing the photograph itself.
export function fixture(w,h,{zoom=1,angle=0,x=0,smile=0,blink=0,jaw=0}={}) {
  const a=zoom*Math.cos(angle),b=zoom*Math.sin(angle)
  const tx=w*(.5+x),ty=h*.5
  const points=landmarks.map(([u,v,z])=>{
    const dx=(.5-u)*w,dy=(v-.5)*h
    return {x:1-(tx+a*dx-b*dy)/w,y:(ty+b*dx+a*dy)/h,z:z*zoom}
  })
  const face=makeFace(points,w,h,true,{
    mouthSmileLeft:smile,mouthSmileRight:smile,jawOpen:jaw,eyeBlinkLeft:blink,eyeBlinkRight:blink
  })
  face.id=1
  return {face,draw(ctx,photo){
    ctx.save()
    ctx.fillStyle='#242429'
    ctx.fillRect(0,0,w,h)
    ctx.translate(tx,ty)
    ctx.transform(-a,-b,-b,a,0,0)
    ctx.drawImage(photo,-w/2,-h/2,w,h)
    ctx.restore()
  }}
}
