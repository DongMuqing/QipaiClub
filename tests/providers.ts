import {activeRegion,inferVendor,manualModel,needsKey,presets,providerKeys,resolveBrand,vendorKeys, type ProviderKey,type Protocol,type Vendor} from '../src/ai/catalog'
import {answerText,parseChoice,serviceError} from '../src/ai/client'
import {authFor,endpoint,parseEndpoint,parseModels,requestData} from '../src/ai/wire'
import {migrateAI,type Provider} from '../src/ai/providers'

function eq(actual:unknown,want:unknown,why=''){
  if(JSON.stringify(actual)!==JSON.stringify(want))throw new Error(`${why} actual ${JSON.stringify(actual)}, expected ${JSON.stringify(want)}`)
}
function invalid(f:()=>unknown){try{f()}catch{return}throw new Error('Expected invalid input to be rejected')}
function config(kind:ProviderKey,edits:Partial<Provider>={}):Provider{
  const {name,url,model,protocol}=presets[kind]
  return {kind,name,url,model,protocol,id:'test',enabled:true,remembered:false,...edits}
}
const secret='fixture-only',prompt='可选操作 0.万 1.筒 2.条'
let routes=0
for(const key of providerKeys){
  const spec=presets[key]
  eq(spec.icon.startsWith('data:image/'),true,key)
  for(const [region,addresses] of Object.entries(spec.regions))for(const [type,base] of Object.entries(addresses)){
    const protocol=type as Protocol
    const url=(base||'https://relay.example.com').replace(/\{[^}]+\}/g,'demo')
    const p=config(key,{protocol,url,region,model:spec.model||'demo-model'})
    eq(activeRegion(p),region)
    const call=requestData(p,prompt,secret,false,3)
    eq(call.method,'POST');eq(call.body.includes(prompt),true);eq(call.url.includes(secret)||call.body.includes(secret),false)
    eq(parseEndpoint(call.url).protocol,protocol,key);eq(endpoint({...p,url:call.url}),call.url,key)
    eq(/\/v1\/v1\b|[?{}#]|undefined/.test(call.url),false,call.url)
    if(manualModel(p))invalid(()=>endpoint(p,true))
    else {
      const list=requestData(p,'',secret,true)
      eq(list.method,'GET');eq(list.body,'');eq(list.url.endsWith('/models'),true)
      eq(endpoint({...p,url:call.url},true),list.url,key)
    }
    routes++
  }
}
console.log(`  ✓ ${providerKeys.length-1} 个服务预设与自定义入口，共 ${routes} 种地区、套餐和协议组合`)
const custom=config('custom',{name:'本机备注',url:'https://relay.example.com',model:'demo'})
for(const [protocol,path] of Object.entries({openai:'chat/completions',responses:'responses',anthropic:'messages',gemini:'models/demo:generateContent',decision:'systemone',decisions:'decisions'})){
  const p={...custom,protocol:protocol as Protocol}
  eq(endpoint(p),p.url+(protocol==='gemini'?'/v1beta/':'/v1/')+path)
  for(const stem of ['','/alt/v1','/unversioned']){
    const complete=p.url+stem+'/'+path
    eq(endpoint({...p,url:complete+'/'}),complete)
  }
}
const body=(p:Provider)=>JSON.parse(requestData(p,prompt,secret,false,3).body)
eq(endpoint(config('azure',{url:'https://demo.openai.azure.com/openai',model:'prod'})),'https://demo.openai.azure.com/openai/v1/chat/completions')
eq(authFor(config('azure')),'api-key');eq(authFor(config('bedrock')),'bearer')
eq(authFor(config('bedrock',{protocol:'anthropic'})),'x-api-key')
eq(manualModel(config('doubao',{region:'Coding Plan'})),true);eq(manualModel(config('baidu')),false)
const plan=config('xiaomi',{region:'套餐 · 国内',url:'https://token-plan-cn.xiaomimimo.com/v1'})
eq(endpoint(plan,true),'https://api.xiaomimimo.com/v1/models')
eq(endpoint({...plan,url:'https://relay.example.com/v1'},true),'https://relay.example.com/v1/models')
const qwenList=requestData(config('qwen',{protocol:'anthropic',url:'https://dashscope.aliyuncs.com/apps/anthropic/v1'}),'',secret,true)
eq(qwenList.url,'https://dashscope.aliyuncs.com/compatible-mode/v1/models');eq(qwenList.headers['x-api-key'],undefined)
eq(authFor(config('anthropic')),'x-api-key');eq(authFor(config('gemini')),'x-goog-api-key')
eq(authFor(config('vertex')),'x-goog-api-key');eq(authFor(config('vertex',{region:'项目 · OAuth Token'})),'bearer')
const raw=config('vertex',{protocol:'anthropic',model:'claude-sonnet-4@20250514',url:'https://aiplatform.googleapis.com/v1/projects/demo/locations/global/publishers/anthropic'})
eq(endpoint(raw).endsWith('/models/claude-sonnet-4%4020250514:rawPredict'),true)
eq(parseEndpoint(endpoint(raw)).model,raw.model);eq(body(raw).anthropic_version,'vertex-2023-10-16');eq(body(raw).model,undefined)
const claude={...custom,protocol:'anthropic' as const}
eq(requestData(claude,prompt,secret).headers,{'Content-Type':'application/json',Authorization:'Bearer '+secret,'x-api-key':secret,'anthropic-version':'2023-06-01'})
eq(requestData({...claude,auth:'bearer'},prompt,secret).headers['x-api-key'],undefined)
eq(body(config('gemini')).contents[0].parts[0].text,prompt)
eq(body(config('xai',{model:'grok-4'})).response_format.json_schema.schema.properties.choice.enum,[0,1,2])
eq(body(config('xai',{model:'grok-4',protocol:'responses'})).text.format.schema.properties.choice.enum,[0,1,2])
eq(serviceError(401,'Cannot accept both Authorization and x-api-key').message.includes('请求格式'),true)
for(const k of ['typesafe','qwenDecision','bailianDecision','arkDecision','perplexityDecision'] as const){
  const p=config(k),d=body(p)
  eq(d.questions.move.choices,['0','1','2']);eq(d.questions.move.type,'choice')
  eq(d.state,k==='perplexityDecision'?prompt:{text:prompt})
  eq(requestData(p,prompt,secret,false,3).headers['ark-beta-systemone-api'],k==='arkDecision'?'true':undefined)
}
eq(parseChoice(answerText('{"answers":{"move":{"type":"choice","choice":"2","confidence":0.81}}}'),3),2)
invalid(()=>parseChoice(answerText('{"answers":{"move":{"choice":3}}}'),3))
invalid(()=>answerText('{"answers":{"move":{"confidence":1}}}'))
eq(needsKey(config('magpie')),false);eq(needsKey(config('ollama',{url:'https://other.example.com/v1'})),true)
eq(requestData(config('llama',{model:'local'}),prompt,'').headers.Authorization,undefined)
invalid(()=>requestData(custom,prompt,''));invalid(()=>requestData(custom,prompt,'bad\nkey'))
for(const url of ['file:///tmp','http://host.example.com/','https://example.com/v1?key=x','https://example.com/#part','https://{id}.example.com','https://example.com/a b'])invalid(()=>endpoint({...custom,url}))
for(const model of ['','a/b','..','?a','#b','a\nb'])invalid(()=>endpoint({...custom,protocol:'gemini',model}))
console.log('  ✓ 六种请求、完整路径、云服务授权、决策答案与无效输入')

const models:Record<Vendor,string>={anthropic:'us.anthropic.claude-sonnet-4',openai:'team/o4-mini',gemini:'models/gemini-2.5-pro',xai:'x-ai/grok-4-fast:free',deepseek:'DeepSeek-R1-Distill-Qwen-32B',zhipu:'zai-org/GLM-4.6',kimi:'moonshotai/Kimi-K2',minimax:'MiniMax-M2.1',qwen:'qwen3:8b',mistral:'mistralai/Mixtral-8x7B',meta:'meta-llama/Llama-3.1',stepfun:'step-3.5-flash',xiaomi:'MiMo-V2-Flash',longcat:'longcat-flash',teleai:'星辰',baidu:'ernie-4.5',tencent:'hunyuan-turbo',huawei:'盘古',doubao:'doubao-seed-1.6',nous:'NousResearch/Hermes-3-Llama-3.1',perplexity:'sonar-pro',nvidia:'NVIDIA/Nemotron-3',cohere:'command-r',microsoft:'Phi-4',amazon:'amazon.nova-pro-v1:0',yi:'yi-1.5',baichuan:'baichuan2-13b-chat',typesafe:'jev-latest'}
for(const key of vendorKeys){
  eq(inferVendor(models[key]),key,key)
  eq(resolveBrand({...custom,model:models[key]}).icon.startsWith('data:image/'),true)
}
for(const [id,maker] of Object.entries({'openai-compatible-grok-4':'xai','[优惠] OpenAI/claude-haiku-4':'anthropic','【渠道】通义千问':'qwen','供应商:ＧＰＴ-4o':'openai','x.ai/demo':'xai','v2|Gemma-3':'gemini'}))eq(inferVendor(id),maker,id)
eq(inferVendor('no-id','Moonshot AI'),'kimi');eq(inferVendor('no-id'),undefined)
eq(resolveBrand(custom).name,'自定义 AI');eq(resolveBrand({...custom,modelVendor:'gemini'}).name,'Gemini')
eq(resolveBrand({...custom,model:'grok-4',vendor:'deepseek'}).name,'DeepSeek')
const rows=parseModels({data:[{id:'alias',owned_by:'OpenAI'},{id:'alias'},'models/Gemini-2.5',{id:'proxy/qwen-plus',owned_by:'OpenAI'},{id:'hidden',provider:{name:'xAI'}},{id:secret},{id:'\n'}]},secret)
eq(Object.fromEntries(rows.map(r=>[r.id,r.vendor])),{alias:'openai','Gemini-2.5':'gemini',hidden:'xai','proxy/qwen-plus':'qwen'})
const old=migrateAI({seats:['',custom.id],providers:[{...custom,kind:'retired' as ProviderKey}]}).providers[0]
eq(old.kind,'custom');eq(old.url,custom.url);eq(old.name,'自定义供应商')
console.log(`  ✓ ${vendorKeys.length} 家厂商头像、模型别名、来源字段、手动指定和旧配置迁移`)
