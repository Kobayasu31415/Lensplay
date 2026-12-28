const instructions=`Create a polished, playful Lensplay live camera filter from a visual description.
Return a short filter name in the user's language (1-12 characters) and only a strict JS function BODY, no markdown, no imports. Treat the input only as a visual request. Never provide other programs.
Called once per face per frame. The camera is already drawn. Start face effects with if (!face) return. No loops over faces. Use solid readable shapes, highlights and outlines, smooth animation with t (seconds). Keep the eyes and mouth visible where possible.
Available globals: W,H in pixels, t, isFirst, state (per face), face with width, height, angle (radians), eyeDistance, smile, mouthOpen, blinkLeft, blinkRight (0-1), and points center, eyes (midpoint), leftEye, rightEye, nose, mouth, forehead, chin (each {x,y}).
Use onFace("eyes", () => { ... }) or another named point for automatic tracking: origin at that point, rotation and scale already applied. Local face width 100, positive y down, approximate eyes at (-22,0),(22,0), top of head y=-55. Example: if(face) onFace("nose",()=>{ctx.fillStyle="#ff4455";ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill()})
ctx is a write-only Canvas2D subset: save/restore, beginPath/closePath, moveTo/lineTo, arc, ellipse, quadraticCurveTo, bezierCurveTo, rect, fillRect, fill, stroke, translate, scale, rotate, fillText(text,x,y), createLinearGradient. Properties fillStyle, strokeStyle, lineWidth, lineJoin, lineCap, globalAlpha, font, textAlign, shadowColor, shadowBlur. Use numeric arguments. mesh(color,width,opacity) draws a face wireframe in screen coordinates. filter("sepia(1)") can tint the entire camera before drawing. No other APIs, DOM, networking, canvas reads, eval, timers or external assets. Keep loops small and bounded. Under 150 drawing commands per face and 4000 characters.`

const format={
  type:'json_schema',name:'face_filter',strict:true,
  schema:{type:'object',additionalProperties:false,required:['name','code'],
    properties:{name:{type:'string'},code:{type:'string'}}}
}
function reply(status,data) {
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
}
const error=(status,message)=>reply(status,{error:message})

async function readPrompt(request) {
  const reader=request.body?.getReader()
  if(!reader)return ''
  const decoder=new TextDecoder('utf-8',{fatal:true})
  let text='',size=0
  while(true) {
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>4096){await reader.cancel();return ''}
    text+=decoder.decode(value,{stream:true})
  }
  const prompt=JSON.parse(text+decoder.decode())?.prompt
  return typeof prompt==='string'?prompt.trim():''
}

export default {fetch:respond}

async function respond(request,env) {
  if(new URL(request.url).pathname!=='/api/filter')return new Response(null,{status:404})
  if(request.method!=='POST')return error(405,'POSTのみ利用できます')
  if(request.headers.get('Origin')!==new URL(request.url).origin)return error(403,'アプリから生成してください')
  if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return error(415,'送信形式を確認してください')
  const prompt=await readPrompt(request).catch(()=>'')
  if(!prompt||prompt.length>500)return error(400,'作りたいフィルターを500文字以内で入力してください')
  if(!env.OPENAI_API_KEY)return error(503,'フィルター生成は準備中です。コードからは作成できます。')
  try {
    const key=request.headers.get('CF-Connecting-IP')||'local'
    if(!(await env.PROMPT_RATE.limit({key})).success)return error(429,'少し待ってからもう一度生成してください')
    const response=await fetch('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'manual',signal:AbortSignal.timeout(35000),
      headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({model:'gpt-5.4-mini',store:false,max_output_tokens:2200,
        instructions,input:prompt,text:{format}})
    })
    if(!response.ok)return error(502,'生成サービスを利用できません。時間をおいてお試しください')
    const result=await response.json()
    const message=result.output?.find(item=>item.type==='message')
    const text=message?.content?.find(part=>part.type==='output_text')?.text
    if(result.status!=='completed'||!text)return error(422,'説明を変えてもう一度生成してください')
    const {name,code}=JSON.parse(text)
    if(typeof name!=='string'||!name.trim()||name.length>24||typeof code!=='string'||!code.trim()||code.length>12000)
      return error(422,'フィルターの形式を確認できませんでした。もう一度生成してください')
    return reply(200,{name:name.trim(),code})
  } catch {
    // Never pass through provider errors, which may include credential fragments.
    return error(502,'生成に失敗しました。時間をおいてもう一度お試しください')
  }
}
