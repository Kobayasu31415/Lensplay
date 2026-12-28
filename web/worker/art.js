// One illustration per request, generated from text only. Never proxy arbitrary URLs.
export async function illustrate(body,env,reply,error){
  const {description}=body
  if(typeof description!=='string'||!description.trim()||description.length>1200)
    return error(400,'素材の説明を確認してください')
  const response=await fetch('https://api.openai.com/v1/images/generations',{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(130000),
    headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({
      model:'gpt-image-2.6-flare',n:1,size:'1024x1024',quality:'medium',
      background:'transparent',output_format:'png',
      prompt:'Create one polished, isolated front-view AR sticker asset for a live face filter. Transparent background with clean alpha edges. No human wearer, no mockup or typography, no ground shadow, no sticker sheet. Center one complete object, no cropping. Crisp silhouette at small size. '+description
    })
  })
  if(!response.ok)return error(502,'画像生成を利用できません')
  const {data,usage}=await response.json()
  const image=data?.[0]?.b64_json
  if(typeof image!=='string'||!image.startsWith('iVBORw0KGgo')||image.length>15999900)
    return error(422,'透過素材を読み込めませんでした',usage)
  return reply(200,{png:'data:image/png;base64,'+image},usage)
}
