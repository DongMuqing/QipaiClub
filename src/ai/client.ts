import { legalMoves } from '../game/engine'
import { seats, suitNames, tileName, wind } from '../game/tiles'
import { meldNames, type Move, type Round } from '../game/types'
import { native, nativeRequest, tokenFor, type Provider } from './providers'
import { answerText as extractAnswer, parseChoice, ReplyError } from './answers'
export {parseChoice} from './answers'

export function moveLabel(m: Move) {
  switch (m.type) {
    case 'discard': return `打${tileName(m.tile)}`
    case 'exchange': return `换出${m.tiles.map(tileName).sort().join('')}`
    case 'missing': return `缺${suitNames[m.suit]}`
    case 'hu': return '胡'
    case 'pass': return '过'
    case 'pong': case 'openKong': return meldNames[m.type]
    case 'addedKong': case 'concealedKong': return `${meldNames[m.type]}${tileName(m.tile)}`
  }
}

export function gamePrompt(g: Round) {
  const options = [...new Map(legalMoves(g).map(m => [moveLabel(m), m])).entries()]
  const self = g.current
  const publicBoard = seats.map(s => {
    const p = g.players[s]
    return {
      方位: wind(s, g.dealer), 状态: p.win ? '已胡' : '在场',
      缺: p.missing !== null && g.phase !== 'missing' ? suitNames[p.missing] : undefined,
      弃牌: p.river.map(tileName), 副露: p.melds.map(m => meldNames[m.type] + tileName(m.tiles[0])),
      手牌: s === self || p.win ? p.hand.map(tileName) : undefined,
    }
  })
  const context = { 玩法: g.rules.mode, 你的方位: wind(self, g.dealer), 剩余: g.wall.length, 牌桌: publicBoard,
    待响应: g.claim ? tileName(g.claim.tile) : undefined, 番数上限: g.rules.cap,
    可选操作: options.map(([key], i) => `${i}.${key}`) }
  const prompt = `四川麻将，换牌须同门三张，定缺后须先打完缺门，不吃。优先胡牌、少放炮，选择进张多的打法。只能选择可选操作里的一个编号。\n${JSON.stringify(context)}`
  return { prompt, options: options.map(([, m]) => m) }
}

type Wire = {url:string; method:'POST'|'GET'; headers:Record<string,string>; body:string}
function root(p:Provider) {
  let url:URL
  try { url=new URL(p.url.trim()) }catch{throw new Error('请填写有效的 API 地址')}
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
  if (!(url.protocol==='https:'||local&&url.protocol==='http:') || url.username || url.password || url.hash || url.search) {
    throw new Error('请使用 HTTPS 或本机地址，密钥请单独填写')
  }
  const prefix=url.href.replace(/\/+$/,'').replace(/\/(chat\/completions|responses|messages|models(?:\/[^/]+:generateContent)?)$/i,'')
  if (prefix===url.origin) return prefix+(p.protocol==='gemini'?'/v1beta':'/v1')
  return prefix
}
export function endpoint(p:Provider,list=false) {
  const base=root(p)
  if(list)return base+'/models'
  if(!p.model.trim())throw new Error('请填写模型 ID，或点击「获取模型」选择')
  switch(p.protocol){
    case 'anthropic':return base+'/messages'
    case 'gemini':return `${base}/models/${encodeURIComponent(p.model.trim().replace(/^models\//,''))}:generateContent`
    case 'responses':return base+'/responses'
    default:return base+'/chat/completions'
  }
}
export function cleanKey(t:string) {return t.trim().replace(/^Bearer\s+/i,'').trim()}
export function isGrok(p:Provider){
  return p.kind==='xai'||/(?:^|[^a-z])grok(?:[^a-z]|$)/i.test(p.model.trim())
}
export function requestData(p:Provider,prompt:string,token:string,list=false,choiceCount=0):Wire {
  const url=endpoint(p,list), model=p.model.trim(), key=cleanKey(token)
  if(!key||/[^\x21-\x7e]/.test(key))throw new Error('请检查 API Token 是否含多余空格或换行')
  const headers:Record<string,string>={'Content-Type':'application/json'}
  const messages=[{role:'user',content:prompt}]
  let data:object
  if(p.protocol==='anthropic') {
    headers['x-api-key']=key;headers['anthropic-version']='2023-06-01'
    if(!native)headers['anthropic-dangerous-direct-browser-access']='true'
    data={model,messages,max_tokens:512}
  }else if(p.protocol==='gemini') {
    headers['x-goog-api-key']=key
    data={contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{responseMimeType:p.numberOnly?'text/plain':'application/json'}}
  }else{
    headers.Authorization=`Bearer ${key}`
    data=p.protocol==='responses'?{model,input:prompt,store:false,stream:false}:{model,messages,stream:false}
    if(!list&&choiceCount>0&&!p.numberOnly&&isGrok(p)){
      const choice={type:'integer',enum:Array.from({length:choiceCount},(_,i)=>i)}
      const format={name:'game_move',strict:true,schema:{type:'object',properties:{choice},required:['choice'],additionalProperties:false}}
      Object.assign(data,p.protocol==='responses'?{text:{format:{type:'json_schema',...format}}}:{response_format:{type:'json_schema',json_schema:format}})
    }
  }
  return {url,headers,method:list?'GET':'POST',body:list?'':JSON.stringify(data)}
}

class UnsupportedFormat extends Error {}

// Map known upstream failures to safe messages. Never display raw errors,
// since some relays echo the authorization header or request payload.
export function serviceError(status:number,text:string,list=false) {
  const match=(re:RegExp)=>re.test(text.slice(0,4096))
  let message:string
  if (status===401||match(/invalid_api_key|api_key_(invalid|required)|无效.*令牌/i)) message='Token 无效或已过期，请核对密钥与服务地址'
  else if(status===402||match(/insufficient_quota|余额不足|额度不足|insufficient balance/i))message='账户余额或配额不足'
  else if(status===429)message='服务限流，请稍后重试'
  else if(list && [400,404,405,501].includes(status))message='此网关未开放模型列表，请手动填写模型 ID'
  else if(match(/model_not_found|model.{0,40}(unknown|not (found|exist|available|support)|does not exist)|模型.{0,24}(不存在|不可用|无权限|无可用渠道|未找到)|no available (channel|account)/i))message='模型不可用，请点「获取模型」选择账户支持的 ID'
  else if(status===403)message='该密钥没有访问权限，或服务商限制了当前网络'
  else if(status>=300&&status<400)message='接口发生跳转，请填写跳转后的完整 API 地址'
  else if(status===404||status===405)message='未找到接口，请核对地址和协议，或切换到 Responses'
  else if(status===408||status===504)message='模型响应超时'
  else if([400,422].includes(status)&&match(/response[_ .-]?format|json[_ .-]?schema|text\.format|structured outputs?|结构化输出/i))return new UnsupportedFormat('中转站不支持结构化输出，可改用纯数字模式')
  else if(status===400||status===422)message='模型 ID 或协议不兼容，请先获取模型并核对接口协议'
  else if(status===502)message='上游连接失败，请检查网络、证书与网关状态'
  else if(status>=500)message='供应商暂时无法处理请求'
  else message='接口返回错误，请检查服务地址与模型'
  return new Error(`${message}（${status}）`)
}

async function request(wire:Wire,parent?:AbortSignal) {
  const ctl=new AbortController(), cancel=()=>ctl.abort()
  if(parent?.aborted)cancel()
  parent?.addEventListener('abort',cancel,{once:true})
  const timer=setTimeout(cancel,wire.method==='GET'?20000:55000)
  let status:number,text:string
  try {
    if(native) {
      const result=JSON.parse(await nativeRequest('model',wire,ctl.signal))
      status=result.status;text=result.text
    } else {
      const proxy=window.chuanmaServer
      const res=await fetch(proxy?'/api/move':wire.url,{
        method:proxy?'POST':wire.method,headers:proxy?{'Content-Type':'application/json','X-Table-Client':'chuanma'}:wire.headers,
        body:proxy?JSON.stringify(wire):wire.method==='GET'?undefined:wire.body,
        credentials:'omit',signal:ctl.signal,redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
      })
      status=res.status;text=await res.text()
    }
  }catch(e){
    if(ctl.signal.aborted)throw new Error(parent?.aborted?'请求已取消':'模型响应超时，请检查网关或换用响应更快的模型')
    if(native && e instanceof Error && /^(域名|代理|TLS|模型响应|网络|无法|请)/.test(e.message))throw e
    throw new Error(!native&&!window.chuanmaServer?'浏览器连接受限或网络异常，请使用桌面版、安卓版或「启动本地网页版」。':'网络连接失败，请检查域名、网络与证书')
  }finally{clearTimeout(timer);parent?.removeEventListener('abort',cancel)}
  if (status<200||status>=300)throw serviceError(status,text,wire.method==='GET')
  if (text.length>1048576)throw new Error('模型返回内容过长，请使用简短回复的模型')
  if (/^\s*<(?:html|!doctype)/i.test(text))throw new Error('该地址返回了网页，请填写 API 地址，例如以 /v1 结尾')
  return text
}

export async function listModels(p:Provider,token:string,signal?:AbortSignal) {
  const text=await request(requestData(p,'',token,true),signal)
  let data
  try{data=JSON.parse(text)}catch{throw new Error('模型列表格式异常，可手动填写模型 ID')}
  if (data?.error)throw serviceError(200,text,true)
  const rows=Array.isArray(data)?data:data?.data??data?.models
  const ids=new Set<string>()
  if(Array.isArray(rows))for(const item of rows){
    const value=typeof item==='string'?item:item?.id??item?.name
    if(typeof value==='string'&&value.length>0&&value.length<=240&&!value.includes(cleanKey(token)))ids.add(value.replace(/^models\//,''))
  }
  if(!ids.size)throw new Error('账户没有返回可用模型，请核对分组或手动填写模型 ID')
  return [...ids].sort((a,b)=>a.localeCompare(b))
}
export function answerText(text:string){return extractAnswer(text,serviceError)}

// Remember explicit parameter rejections for this session. Never retry a
// successful completion or an authentication, quota, network or timeout error.
const plainOnly=new Set<string>()

export async function modelChoice(p:Provider,prompt:string,count:number,signal:AbortSignal|undefined,token=tokenFor(p.id)) {
  const key=JSON.stringify([endpoint(p),p.model.trim()])
  const ask=(plain:boolean)=>{
    const instruction=`编号从 0 开始，允许范围 0 至 ${count-1}。`+(plain?'只回复一个十进制整数，不加其他文字。':'仅回复 JSON 对象，字段 choice 的值为整数编号，不要解释或添加标记。')
    const query=prompt.replace(/\n|$/,m=>instruction+m)
    return request(requestData({...p,numberOnly:plain},query,token,false,count),signal)
  }
  const plain=!!p.numberOnly||plainOnly.has(key)
  let raw:string
  try{raw=await ask(plain)}catch(e){
    if(!(e instanceof UnsupportedFormat)||plain||!isGrok(p)||!['openai','responses'].includes(p.protocol)||signal?.aborted)throw e
    plainOnly.add(key);raw=await ask(true)
  }
  return parseChoice(answerText(raw),count)
}
export async function testProvider(p:Provider,token:string,signal?:AbortSignal) {
  try{
    await modelChoice(p,'出牌接口测试。从 0.万、1.筒、2.条 中任选一个编号。',3,signal,token)
    return ''
  }catch(e){
    if(!(e instanceof ReplyError))throw e
    return `接口已连接，出牌测试未通过。${e.message}。${p.numberOnly?'请用「获取模型」核对模型 ID，或换用支持的协议。':'可开启「纯数字模式」后再次测试。'}`
  }
}
export async function remoteMove(g:Round,p:Provider,signal:AbortSignal) {
  const {prompt,options}=gamePrompt(g)
  return options[await modelChoice(p,prompt,options.length,signal)]
}
