// Shared assets are small, re-encoded PNGs. No URLs, SVG, EXIF or VM access to pixels.
const prefix='data:image/png;base64,'
export function validSprite(src){
  if(typeof src!=='string'||src.length>230000||!src.startsWith(prefix+'iVBORw0KGgo'))return false
  try{
    const header=atob(src.slice(prefix.length,prefix.length+32))
    const size=i=>header.charCodeAt(i)*256+header.charCodeAt(i+1)
    return header.slice(12,16)==='IHDR'&&!size(16)&&!size(20)&&size(18)>0&&size(18)<=384&&size(22)>0&&size(22)<=384
  }catch{return false}
}
async function decode(src){
  const img=new Image()
  img.src=src
  await img.decode()
  return img
}
export async function loadSprite(src){
  if(!validSprite(src))throw Error('画像素材の形式が正しくありません')
  return decode(src)
}
export async function prepareSprite(source){
  const file=source instanceof Blob
  if(file){
    if(source.size>10000000||!['image/png','image/webp','image/jpeg'].includes(source.type))
      throw Error('10MB以内のPNG、JPEG、WebPを選んでください')
  }else if(typeof source!=='string'||!source.startsWith(prefix)||source.length>16000000)throw Error('画像を生成できませんでした')
  const url=file?URL.createObjectURL(source):source
  try{
    const img=await decode(url)
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const ratio=Math.min(1,768/Math.max(img.width,img.height))
    const w=canvas.width=Math.max(1,Math.round(img.width*ratio))
    const h=canvas.height=Math.max(1,Math.round(img.height*ratio))
    ctx.drawImage(img,0,0,w,h)
    const {data}=ctx.getImageData(0,0,w,h)
    let l=w,r=-1,top=h,b=-1
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(data[(y*w+x)*4+3]<15)continue
      l=Math.min(l,x);r=Math.max(r,x);top=Math.min(top,y);b=Math.max(b,y)
    }
    if(r<0)throw Error('素材が透明です')
    const sw=r-l+1,sh=b-top+1
    for(const limit of [384,304,240,192,152]){
      const scale=Math.min(1,limit/Math.max(sw,sh))
      canvas.width=Math.max(1,Math.round(sw*scale))
      canvas.height=Math.max(1,Math.round(sh*scale))
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(img,l*img.width/w,top*img.height/h,sw*img.width/w,sh*img.height/h,0,0,canvas.width,canvas.height)
      const png=canvas.toDataURL()
      if(validSprite(png))return png
    }
    throw Error('素材を縮小できませんでした')
  }finally{if(file)URL.revokeObjectURL(url)}
}

// The room snapshot has a 64 KiB limit. Share only IDs there, fetching each
// asset directly from peers. Any participant with the image can serve late joiners.
async function fingerprint(value) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
export function spriteStore(room,peers){
  const images=new Map()
  const action=room.makeAction('sprites',{kind:'request'})
  action.onRequest(id=>images.get(id)||'')
  async function receive(id,signal){
    for(let i=0;i<4;i++){
      for(const target of peers.keys()){
        signal.throwIfAborted()
        try{
          const value=await action.request(id,{target,timeoutMs:5000,signal})
          if(validSprite(value)&&await fingerprint(value)===id){
            images.set(id,value)
            return value
          }
        }catch{signal.throwIfAborted()}
      }
      await new Promise(resolve=>setTimeout(resolve,300*(i+1)))
    }
    throw Error('画像素材を受信できませんでした。再入室してください')
  }
  return {
    async pack(value){
      const items=[]
      for(const {asset,...item} of value.items){
        if(asset){
          if(!validSprite(asset))throw Error('画像素材を確認してください')
          item.spriteId=await fingerprint(asset)
          images.set(item.spriteId,asset)
        }
        items.push(item)
      }
      return {...value,items}
    },
    async unpack(value,signal){
      const items=[]
      for(const item of value.items){
        signal.throwIfAborted()
        const id=item.spriteId
        if(!id){items.push(item);continue}
        const asset=images.get(id)||await receive(id,signal)
        items.push({...item,asset})
      }
      const keep=new Set(items.map(item=>item.spriteId))
      for(const id of images.keys())if(!keep.has(id))images.delete(id)
      return {...value,items}
    }
  }
}
