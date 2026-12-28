// Run the Worker locally. The provider is stubbed and no API key is needed.
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const origin='https://lensplay.test'
const key=randomUUID()
const calls=[]
const sample={name:'赤い鼻',code:'if(face)onFace("nose",()=>ctx.fillRect(-5,-5,10,10))'}
const dir='web/.cloudflare/output/v1/workers/default'
const rate=JSON.parse(readFileSync(dir+'/worker.config.json')).env.PROMPT_RATE
const options={
  modules:true,scriptPath:dir+'/bundle/index.js',compatibilityDate:'2026-12-01',
  ratelimits:{PROMPT_RATE:{namespace_id:rate.namespace,simple:rate.simple}},
  outboundService:async request=>{
    const body=await request.json()
    calls.push({url:request.url,auth:request.headers.get('Authorization'),body})
    if(request.url==='https://api.openai.com/v1/images/generations'){
      assert.equal(body.model,'gpt-image-2.6-flare')
      assert.equal(body.background,'transparent')
      assert.equal(body.n,1)
      return Response.json({usage:{input_tokens:1400,input_tokens_details:{cached_tokens:100},output_tokens:90},
        data:[{b64_json:'iVBORw0KGgo=',secret:key}]})
    }
    const studio=body.text.format.name
    if(studio.startsWith('studio_')){
      assert.equal(body.model,'gpt-5.4')
      assert(!JSON.stringify(body).includes('never send'))
      const output={
        studio_plan:{criteria:'triggers once',view:'blink',a:'first',b:'second',assetPrompt:'a transparent sticker'},
        studio_draw:body.input.includes('long-title')?{...sample,name:'A'.repeat(35)}:sample,
        studio_compare:{action:'approve',pick:'a',usable:true,evidence:'ok'}
      }[studio]
      return Response.json({status:'completed',usage:{input_tokens:1400,input_tokens_details:{cached_tokens:100},output_tokens:90},
        output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({...output,privateData:key})}]}]})
    }
    if(Array.isArray(body.input)){
      const {brief}=JSON.parse(body.input[0].content[0].text)
      return Response.json({status:'completed',usage:{input_tokens:1400,input_tokens_details:{cached_tokens:100},output_tokens:90},
        output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
          evidence:'test',verdict:brief,code:'()=>{'+sample.code+'}',privateData:key
        })}]}]})
    }
    if(body.input==='failure')return new Response(key,{status:401})
    if(body.input==='broken')return Response.json({status:'incomplete'})
    return Response.json({status:'completed',output:[{type:'message',content:[
      {type:'output_text',text:JSON.stringify({...sample,code:body.input==='黒猫の耳'?'\x60\x60\x60js\nfunction () {\n'+sample.code+'\n}\n\x60\x60\x60':sample.code,privateData:key})}
    ]}]})
  }
}
const server=new Miniflare(convertV4MiniflareOptions(options))
async function send(prompt,expected,from=origin,check) {
  const res=await server.dispatchFetch(origin+'/api/filter'+(check?.step?'/studio':check?'/review':''),{
    method:'POST',headers:{Origin:from,'Content-Type':'application/json'},
    body:JSON.stringify({prompt,...check,room:'never send',model:'ignored'})
  })
  assert.equal(res.status,expected)
  assert.equal(res.headers.get('Cache-Control'),'no-store')
  const data=await res.text()
  assert(!data.includes(key))
  if(check&&expected===200)assert.equal(res.headers.get('x-lensplay-tokens'),'1400,100,90')
  return JSON.parse(data)
}
try {
  await send('test',503)
  await server.setOptions(convertV4MiniflareOptions({...options,bindings:{OPENAI_API_KEY:key}}))
  await send('test',403,'https://other.test')
  await send(' ',400)
  await send('a'.repeat(501),400)
  await send('a'.repeat(4600),400)
  assert.equal(calls.length,0)
  assert.deepEqual(await send('赤い鼻',200),sample)
  assert.equal(calls[0].url,'https://api.openai.com/v1/responses')
  assert.equal(calls[0].auth,'Bearer '+key)
  const {body}=calls[0]
  assert.equal(body.input,'赤い鼻')
  assert.equal(body.store,false)
  assert.equal(body.model,'gpt-5.4-mini')
  assert(!JSON.stringify(body).includes('never send'))
  await send('failure',502)
  await send('broken',422)
  assert.deepEqual(await send('黒猫の耳',200),sample)
  assert.match(calls.at(-1).body.instructions,/parts\.catEars/)
  assert.match(calls.at(-1).body.instructions,/custom JS/)
  const planned=await send('test',200,origin,{step:'plan'})
  assert.equal(planned.view,'blink')
  assert.equal(planned.assetPrompt,'a transparent sticker')
  assert(calls.at(-1).body.text.format.schema.required.includes('assetPrompt'))
  await send('test',429)
  assert.equal(calls.length,5)
  const failed={code:'return',final:false,failure:'No visible changes'}
  const image='data:image/jpeg;base64,'+Buffer.from([255,216,255,192,0,11,8,2,160,3,128,1,1,17,0,255,217]).toString('base64')
  const sheet={code:'return',final:false,image,changes:[50,60,70]}
  await send('approve',400,origin,{...sheet,image:'https://other.test/a.jpg'})
  await send('approve',400,origin,{...sheet,image:'data:image/jpeg;base64,/9j/invalid'})
  await send('approve',400,origin,{...failed,final:true})
  assert.equal(calls.length,5)
  assert.deepEqual(await send('revise',200,origin,failed),{approved:false,usable:false,feedback:'test',code:sample.code})
  assert.equal(calls.at(-1).body.input[0].content.length,1)
  await send('approve',422,origin,failed)
  assert.deepEqual(await send('revise',200,origin,sheet),{approved:false,usable:false,feedback:'test',code:sample.code})
  const input=calls.at(-1).body.input[0].content
  assert.deepEqual(input[1],{type:'input_image',image_url:image,detail:'high'})
  assert(!input[0].text.includes('never send'))
  assert.match((await send('reject',422,origin,{...sheet,final:true})).error,/test/)
  assert.deepEqual(await send('approve',200,origin,{...sheet,final:true}),{approved:true})
  assert.deepEqual(await send('improve',200,origin,sheet),{approved:false,usable:true,feedback:'test',code:sample.code})
  await send('previous',400,origin,{...sheet,previous:image,round:0})
  await send('approve',400,origin,{...sheet,round:3})
  await send('approve',400,origin,{...sheet,round:2})
  assert.deepEqual(await send('previous',200,origin,{...sheet,previous:image,round:1}),{usePrevious:true})
  assert.equal(calls.at(-1).body.input[0].content.length,3)
  assert.deepEqual(await send('previous',200,origin,{...sheet,previous:image,round:2,final:true}),{usePrevious:true})
  await send('test',429,origin,{step:'plan'})
  const criteria='triggers once'
  assert.deepEqual(await send('test',200,origin,{step:'draw',criteria,direction:'first',slot:'a'}),sample)
  assert.equal((await send('long-title',200,origin,{step:'draw',criteria,direction:'first',slot:'b'})).name.length,24)
  assert.equal((await send('test',200,origin,{step:'art',description:'one sticker'})).png,'data:image/png;base64,iVBORw0KGgo=')
  await send('test',400,origin,{step:'art',description:' '})
  await send('test',400,origin,{step:'draw',slot:'a',direction:'test',criteria,reference:'https://example.org/image.jpg'})
  const item={code:sample.code,metrics:[],image,detail:image}
  const compare={step:'compare',criteria,round:0,view:'blink',items:[item,item]}
  await send('test',400,origin,{...compare,round:4})
  await send('test',400,origin,{...compare,items:[{...item,detail:'https://example.org'}]})
  await send('test',400,origin,{...compare,view:'unknown'})
  assert.equal((await send('test',200,origin,compare)).action,'approve')
  assert.equal(calls.at(-1).body.input[0].content.filter(v=>v.type==='input_image').length,4)
  await send('test',422,origin,{...compare,items:[failed]})
  console.log('Studio tools, images, model, shared rate limit and invalid approvals OK')
  console.log('Vision input, failed renders, repairs, final approval and usage reporting OK')
  console.log('Worker validation, response sanitization and five requests per minute OK')
}finally{await server.dispose()}
