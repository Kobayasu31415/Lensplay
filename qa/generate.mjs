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
    if(body.input==='failure')return new Response(key,{status:401})
    if(body.input==='broken')return Response.json({status:'incomplete'})
    return Response.json({status:'completed',output:[{type:'message',content:[
      {type:'output_text',text:JSON.stringify({...sample,privateData:key})}
    ]}]})
  }
}
const server=new Miniflare(convertV4MiniflareOptions(options))
async function send(prompt,expected,from=origin) {
  const res=await server.dispatchFetch(origin+'/api/filter',{
    method:'POST',headers:{Origin:from,'Content-Type':'application/json'},
    body:JSON.stringify({prompt,room:'never send',model:'ignored'})
  })
  assert.equal(res.status,expected)
  assert.equal(res.headers.get('Cache-Control'),'no-store')
  const data=await res.text()
  assert(!data.includes(key))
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
  await send('test',200)
  await send('test',200)
  await send('test',429)
  assert.equal(calls.length,5)
  console.log('Worker validation, response sanitization and five requests per minute OK')
}finally{await server.dispose()}
