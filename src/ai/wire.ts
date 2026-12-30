import {activeRegion,inferVendor,manualModel,needsKey,presets,type AuthMode,type Protocol,type Vendor} from './catalog'
import {native,type Provider} from './providers'

export type Wire={url:string;method:'POST'|'GET';headers:Record<string,string>;body:string}
export function parseEndpoint(input:string):{protocol?:Protocol;model?:string}{
  let path:string
  try{path=new URL(input.trim()).pathname.replace(/\/+$/,'')}catch{return {}}
  const found=path.match(/\/models\/([^/]+):(generateContent|rawPredict)$/i)
  if(found){
    let model=''
    try{model=decodeURIComponent(found[1])}catch{return {}}
    return {protocol:found[2].toLowerCase()==='rawpredict'?'anthropic':'gemini',model}
  }
  if(/\/chat\/completions$/i.test(path))return {protocol:'openai'}
  if(/\/responses$/i.test(path))return {protocol:'responses'}
  if(/\/messages$/i.test(path))return {protocol:'anthropic'}
  if(/\/decisions$/i.test(path))return {protocol:'decisions'}
  if(/\/systemone$/i.test(path))return {protocol:'decision'}
  return {}
}
const vertexModel=(base:string)=>/\/publishers\/anthropic$/i.test(base)
function modelList(p:Provider,base:string){
  if(manualModel(p))throw new Error('此服务请手填模型 ID')
  const routes=presets[p.kind].regions[activeRegion(p)]
  // Never send a custom gateway's token to the preset's original address.
  if(routes[p.protocol]===base){
    if(p.kind==='xiaomi')return 'https://api.xiaomimimo.com/v1/models'
    if(p.kind==='perplexity'&&activeRegion(p)==='Sonar')return base+'/v1/models'
    if(p.protocol==='anthropic'&&routes.openai&&new URL(routes.openai).origin===new URL(base).origin)return routes.openai+'/models'
  }
  return base+'/models'
}
export function endpoint(p:Provider,list=false){
  const raw=p.url.trim()
  if(/[{}<>]|%7b|%7d/i.test(raw))throw new Error('请先把地址里的占位符替换为你的项目、工作空间或资源 ID')
  let url:URL
  try{url=new URL(raw)}catch{throw new Error('请填写有效的 API 地址，包含 https:// 或本机 http://')}
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
  if(!(url.protocol==='https:'||local&&url.protocol==='http:')||url.username||url.password||/[?#]/.test(raw)||/\s/.test(raw))throw new Error('请使用 HTTPS 或本机地址。密钥单独填写，地址不可带查询参数')
  const original=url.pathname.replace(/\/+$/,'')
  const path=original.replace(/\/(chat\/completions|responses|messages|systemone|decisions|models(?:\/[^/]+:(?:generateContent|rawPredict))?)$/i,'').replace(/\/+$/,'')
  // An explicit endpoint (including a root-level /chat/completions) is authoritative.
  const exact=original!==path||Object.values(presets[p.kind].regions).some(routes=>Object.values(routes).includes(url.origin+path))
  let base=url.origin+path
  if(!path&&!exact)base+=p.kind==='azure'?'/openai/v1':p.protocol==='gemini'?'/v1beta':'/v1'
  if(!exact&&p.kind==='azure'&&path==='/openai')base+='/v1'
  if(!exact&&p.protocol==='anthropic'&&/\/anthropic$/i.test(base)&&!vertexModel(base))base+='/v1'
  if(list)return modelList(p,base)
  const model=p.model.trim()
  if(!model)throw new Error('请填写模型 ID，或点击「获取模型」选择')
  if(model.length>240||/[\x00-\x1f\x7f]/.test(model))throw new Error('模型 ID 过长或含无效字符')
  if(p.protocol==='gemini'||(p.protocol==='anthropic'&&vertexModel(base))){
    const id=model.replace(/^models\//,'')
    if(!id||id==='.'||id==='..'||/[/?#\\]/.test(id))throw new Error('请填写该协议的原始模型 ID。带路由前缀的中转模型可选 OpenAI 兼容')
    return `${base}/models/${encodeURIComponent(id)}:${p.protocol==='gemini'?'generateContent':'rawPredict'}`
  }
  const suffix={openai:'chat/completions',responses:'responses',anthropic:'messages',decision:'systemone',decisions:'decisions'}[p.protocol]
  if(!suffix)throw new Error('请重新选择接口协议')
  return `${base}/${suffix}`
}
export function cleanKey(t:string){return t.trim().replace(/^Bearer\s+/i,'').trim()}
export function isGrok(p:Provider){return p.kind==='xai'||inferVendor(p.model)==='xai'||p.modelVendor==='xai'}
export function authFor(p:Provider):Exclude<AuthMode,'auto'>{
  if(p.auth&&p.auth!=='auto')return p.auth
  if(p.kind==='vertex'||p.url.includes('/projects/')&&p.url.includes('/publishers/'))return activeRegion(p).includes('OAuth')||p.url.includes('/projects/')?'bearer':'x-goog-api-key'
  if(p.protocol==='anthropic'&&(p.kind==='bedrock'||p.kind==='mantle'))return 'x-api-key'
  const preset=presets[p.kind]
  if(preset.auth&&preset.auth!=='auto')return preset.auth
  if(p.protocol==='anthropic'){
    let host=''
    try{host=new URL(p.url).hostname}catch{/* The form can still contain a partial address. */}
    if(p.kind==='anthropic'||host==='api.anthropic.com'||/^bedrock-(?:runtime|mantle)\./.test(host))return 'x-api-key'
    return 'both'
  }
  if(p.protocol==='gemini')return 'x-goog-api-key'
  return 'bearer'
}
export function requestData(p:Provider,prompt:string,token:string,list=false,choiceCount=0):Wire{
  const url=endpoint(p,list),model=p.model.trim(),key=cleanKey(token)
  const listingViaChat=list&&p.protocol==='anthropic'&&presets[p.kind].regions[activeRegion(p)].openai!==undefined&&
    (url===presets[p.kind].regions[activeRegion(p)].openai+'/models'||url==='https://api.xiaomimimo.com/v1/models')
  const auth=authFor(listingViaChat?{...p,protocol:'openai'}:p)
  if((!key&&needsKey(p))||/[^\x21-\x7e]/.test(key))throw new Error('请检查 API Token 是否正确，是否含多余空格或换行')
  const headers:Record<string,string>={'Content-Type':'application/json'}
  if(key){
    if(auth==='bearer'||auth==='both')headers.Authorization='Bearer '+key
    if(auth==='both')headers['x-api-key']=key
    else if(auth!=='bearer')headers[auth]=key
  }
  if(listingViaChat||list&&p.protocol!=='anthropic')return {url,headers,method:'GET',body:''}
  const messages=[{role:'user',content:prompt}]
  let data:object
  if(p.protocol==='anthropic'){
    if(url.endsWith(':rawPredict'))data={anthropic_version:'vertex-2023-10-16',messages,max_tokens:1024}
    else{
      headers['anthropic-version']='2023-06-01'
      if(!native&&typeof window!=='undefined'&&!window.chuanmaServer)headers['anthropic-dangerous-direct-browser-access']='true'
      data={model,messages,max_tokens:1024}
    }
  }else if(p.protocol==='gemini'){
    data={contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{responseMimeType:p.numberOnly?'text/plain':'application/json'}}
  }else if(p.protocol==='decision'||p.protocol==='decisions'){
    if(p.kind==='arkDecision'&&new URL(url).hostname==='ark.cn-beijing.volces.com')headers['ark-beta-systemone-api']='true'
    const choices=Array.from({length:choiceCount},(_,i)=>String(i))
    data={model,state:p.protocol==='decision'?{text:prompt}:prompt,questions:{move:{type:'choice',instructions:'根据牌局选择一个合法操作编号，争取在本局获得最佳结果。',choices}}}
  }else{
    data=p.protocol==='responses'?{model,input:prompt,store:false,stream:false}:{model,messages,stream:false}
    if(!list&&choiceCount>0&&!p.numberOnly&&isGrok(p)){
      const choice={type:'integer',enum:Array.from({length:choiceCount},(_,i)=>i)}
      const format={name:'game_move',strict:true,schema:{type:'object',properties:{choice},required:['choice'],additionalProperties:false}}
      Object.assign(data,p.protocol==='responses'?{text:{format:{type:'json_schema',...format}}}:{response_format:{type:'json_schema',json_schema:format}})
    }
  }
  return {url,headers,method:list?'GET':'POST',body:list?'':JSON.stringify(data)}
}
export type ModelInfo={id:string;vendor?:Vendor}
export function parseModels(data:unknown,token:string):ModelInfo[]{
  if(!data||typeof data!=='object')return []
  const obj=data as Record<string,unknown>
  const rows=Array.isArray(data)?data:obj.data??obj.models??obj.value
  if(!Array.isArray(rows))return []
  const key=cleanKey(token),map=new Map<string,ModelInfo>()
  for(const item of rows){
    const value=typeof item==='string'?item:item?.id??item?.name??item?.model
    if(typeof value!=='string'||value.length>240||/[\x00-\x1f\x7f]/.test(value)||(key&&value.includes(key)))continue
    const id=value.trim().replace(/^models\//,'')
    if(!id||map.size>=4000)continue
    const owner=[item?.owned_by,item?.owner,item?.vendor,item?.provider?.name,item?.provider,item?.publisher,item?.organization,item?.displayName,item?.canonical_slug].filter(x=>typeof x==='string').join('/')
    const vendor=inferVendor(id,owner)??map.get(id)?.vendor
    map.set(id,{id,vendor})
  }
  return [...map.values()].sort((a,b)=>a.id.localeCompare(b.id))
}
