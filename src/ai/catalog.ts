import {icons} from './icons'
import type {Provider} from './providers'

// Each URL is the base for one wire protocol, including its API version.
// Public endpoint reference: github.com/yetone/magpie, internal/provider/presets.go.
export const protocols={openai:'OpenAI 兼容',responses:'OpenAI Responses',anthropic:'Anthropic Messages',gemini:'Gemini API',decision:'System One 决策',decisions:'Perplexity Decisions'}
export type Protocol=keyof typeof protocols
export type AuthMode='auto'|'bearer'|'x-api-key'|'api-key'|'x-goog-api-key'|'both'
type Family='vendor'|'relay'|'local'|'decision'|'custom'
type Routes=Partial<Record<Protocol,string>>
type Regions=Record<string,Routes>
type Options={group?:Family;aliases?:string;regions?:Regions;hint?:string;manual?:boolean;auth?:AuthMode;protocol?:Protocol}
export type Preset={name:string;icon:string;url:string;model:string;protocol:Protocol;group:Family;aliases:string;regions:Regions;hint?:string;manual?:boolean;auth?:AuthMode}
const chat=(base:string,messages?:string,responses=false):Routes=>({openai:base,...(responses?{responses:base}:{}),...(messages?{anthropic:messages+'/v1'}:{})})
const open=(base:string,anthropic?:string)=>chat(base,anthropic,true)
function preset(name:string,icon:keyof typeof icons,routes:Routes,model='',options:Options={}):Preset{
  const regions=options.regions??{'默认':routes}
  const first=Object.values(regions)[0]
  const protocol=options.protocol??Object.keys(first)[0] as Protocol
  return {group:'vendor',aliases:'',...options,name,icon:icons[icon],model,regions,protocol,url:first[protocol]??''}
}
const relay=(name:string,icon:keyof typeof icons,routes:Routes,options:Options={})=>preset(name,icon,routes,'',{group:'relay',...options})
const local=(name:string,icon:keyof typeof icons,routes:Routes)=>preset(name,icon,routes,'',{group:'local',hint:'连接当前设备上的服务。仅限本机回环地址可留空 Token。'})
const decision=(name:string,icon:keyof typeof icons,base:string,model:string,regions?:Regions)=>preset(name,icon,{decision:base},model,{group:'decision',manual:true,regions,hint:'决策接口直接从本局合法动作中选择编号，请使用支持选择题的决策模型。'})
const kimi=(host:string)=>chat(`https://${host}/v1`,`https://${host}/anthropic`)
const code=(host:string)=>chat(`https://${host}/coding/v1`,`https://${host}/coding`)
const glm=(base:string)=>({'按量计费':chat(`${base}/paas/v4`,`${base}/anthropic`),'Coding Plan':{...chat(`${base}/coding/paas/v4`,`${base}/anthropic`),responses:`${base}/v1`}})
const step=(host:string)=>chat(`https://${host}/v1`,`https://${host}`)
const mimo=(sub:string)=>open(`https://${sub}.xiaomimimo.com/v1`,`https://${sub}.xiaomimimo.com/anthropic`)
const baidu=(path='')=>open('https://qianfan.baidubce.com/v2'+path,'https://qianfan.baidubce.com/anthropic'+path)
const tencent=(intl=false,plan=false)=>{const base=`https://tokenhub${intl?'-intl':''}.tencentmaas.com`;return plan?open(`${base}/plan/v3`,`${base}/plan/anthropic`):open(`${base}/v1`,base)}
const ark=(path='')=>open(`https://ark.cn-beijing.volces.com/api${path}/v3`,path?`https://ark.cn-beijing.volces.com/api${path}`:undefined)
const ali=(host:string,responses=false)=>chat(`https://${host}/compatible-mode/v1`,`https://${host}/apps/anthropic`,responses)
const bailian='token-plan.cn-beijing.maas.aliyuncs.com'
const areas=['ap-southeast-1','us-east-1','eu-central-1','ap-northeast-1','cn-hongkong','cn-beijing']
function bedrock(mantle:boolean):Regions{
  const list=mantle?'us-east-1 us-east-2 us-west-2 eu-central-1 eu-central-2 eu-north-1 eu-south-1 eu-west-1 eu-west-2 ap-northeast-1 ap-northeast-2 ap-south-1 ap-southeast-1 ap-southeast-2 ap-southeast-3 ap-southeast-4 sa-east-1':'us-east-1 us-east-2 us-west-2 eu-central-1 eu-west-1 eu-west-3 ap-northeast-1 ap-southeast-1 ap-southeast-2 ap-south-1'
  return Object.fromEntries(list.split(' ').map(region=>{
    const base=mantle?`https://bedrock-mantle.${region}.api.aws`:`https://bedrock-runtime.${region}.amazonaws.com`
    return [region,open(base+(mantle?'/v1':'/openai/v1'),base+'/anthropic')]
  }))
}
const vertexBase='https://aiplatform.googleapis.com/v1'
const vertexProject=vertexBase+'/projects/{项目 ID}/locations/global'
const cloudHint='使用 Bedrock API Key。Claude 选择 Messages，GPT 选择 Responses。请核对区域与模型 ID。'
const magpieBase='http://127.0.0.1:3425'
export const presets={
  anthropic:preset('Anthropic','anthropic',{anthropic:'https://api.anthropic.com/v1'},'claude-haiku-4-5',{aliases:'Claude 克劳德'}),
  openai:preset('OpenAI','openai',open('https://api.openai.com/v1'),'gpt-4o-mini',{aliases:'GPT ChatGPT o1 o3 o4'}),
  gemini:preset('Google Gemini','gemini',{gemini:'https://generativelanguage.googleapis.com/v1beta',openai:'https://generativelanguage.googleapis.com/v1beta/openai'},'gemini-2.5-flash',{aliases:'谷歌'}),
  vertex:preset('Vertex AI','vertex',{},'gemini-2.5-flash',{aliases:'Google Cloud 谷歌云',regions:{'Express · API Key':{gemini:vertexBase+'/publishers/google'},'项目 · OAuth Token':{gemini:vertexProject+'/publishers/google',openai:vertexProject+'/endpoints/openapi',anthropic:vertexProject+'/publishers/anthropic'}},manual:true,hint:'Express 使用 API Key。项目模式请将地址中的项目 ID 和地区改成实际值，填写短期 OAuth 访问令牌。'}),
  deepseek:preset('DeepSeek','deepseek',open('https://api.deepseek.com/v1','https://api.deepseek.com/anthropic'),'deepseek-chat',{aliases:'深度求索'}),
  xai:preset('xAI','xai',open('https://api.x.ai/v1','https://api.x.ai'),'',{aliases:'Grok',hint:'填入 xAI 的 API Key 后点「获取模型」，选择账号可用的 Grok 文本模型。中转密钥请用「自定义供应商」。'}),
  meta:preset('Meta','meta',open('https://api.meta.ai/v1'),'',{aliases:'Llama Muse'}),
  kimi:preset('Kimi','kimi',{},'moonshot-v1-8k',{aliases:'Moonshot 月之暗面',regions:{'中国大陆':kimi('api.moonshot.cn'),'国际':kimi('api.moonshot.ai')}}),
  kimiCode:preset('Kimi Code','kimi',{},'kimi-for-coding',{aliases:'Moonshot 编程',regions:{'中国大陆':code('api.kimi.com'),'国际':code('api.kimi.ai')}}),
  zhipu:preset('Zhipu GLM','zhipu',{},'glm-4-flash',{aliases:'智谱清言 智谱 AI',regions:glm('https://open.bigmodel.cn/api')}),
  zai:preset('Z.ai','zai',{},'',{aliases:'智谱国际 GLM',regions:glm('https://api.z.ai/api')}),
  minimax:preset('MiniMax','minimax',{},'MiniMax-M2',{aliases:'海螺 稀宇',regions:{'中国大陆':kimi('api.minimaxi.com'),'国际':kimi('api.minimax.io')}}),
  stepfun:preset('StepFun','stepfun',{},'',{aliases:'阶跃星辰',regions:{'中国大陆':step('api.stepfun.com'),'国内 Step Plan':step('api.stepfun.com/step_plan'),'国际':step('api.stepfun.ai'),'国际 Step Plan':step('api.stepfun.ai/step_plan')}}),
  xiaomi:preset('Xiaomi MiMo','xiaomi',{},'',{aliases:'小米',regions:{'按量计费':mimo('api'),'套餐 · 国内':mimo('token-plan-cn'),'套餐 · 新加坡':mimo('token-plan-sgp'),'套餐 · 欧洲':mimo('token-plan-ams')}}),
  longcat:preset('LongCat','longcat',open('https://api.longcat.chat/openai/v1','https://api.longcat.chat/anthropic'),'',{aliases:'美团',auth:'bearer'}),
  teleai:preset('TeleAI','teleai',open('https://api-maas.teleai.com.cn/v1','https://api-maas.teleai.com.cn'),'Xing4.1-Preview',{aliases:'电信 星辰',manual:true,auth:'bearer',hint:'请对照控制台手填区分大小写的模型 ID，例如 TeleChat3-438B-A24B。'}),
  baidu:preset('Baidu Qianfan','baidu',{},'',{aliases:'百度千帆 文心 ERNIE',regions:{'按量计费':baidu(),'个人套餐':baidu('/tokenplan/personal'),'企业套餐':baidu('/tokenplan/team')}}),
  tencent:preset('Tencent Cloud','tencent',{},'',{aliases:'腾讯云 混元 Hunyuan TokenHub',regions:{'中国大陆':tencent(),'国内套餐':tencent(false,true),'国际':tencent(true),'国际套餐':tencent(true,true)}}),
  huawei:preset('Huawei Cloud','huawei',{},'',{aliases:'华为云 MaaS',regions:{'按量计费':chat('https://api.modelarts-maas.com/openai/v1','https://api.modelarts-maas.com/anthropic'),'套餐':chat('https://api.modelarts-maas.com/plan/v2','https://api.modelarts-maas.com/plan/anthropic')}}),
  doubao:preset('Volcengine Ark','ark',{},'',{aliases:'豆包 字节 火山方舟 Doubao',regions:{'按量计费':ark(),'Coding Plan':ark('/coding'),'Agent Plan':ark('/plan')},hint:'可填写模型 ID 或你在方舟控制台创建的接入点 ID。'}),
  qwen:preset('Qwen','qwen',{},'qwen-plus',{aliases:'通义千问 阿里云 百炼 DashScope',regions:{'中国大陆':ali('dashscope.aliyuncs.com'),'国际':ali('dashscope-intl.aliyuncs.com')}}),
  qwenPlan:preset('Qwen Plan','qwen',ali('token-plan.maas.qianwenaiapi.com'),'',{aliases:'千问套餐'}),
  bailian:preset('Bailian Plan','bailian',ali(bailian,true),'',{aliases:'百炼套餐'}),
  alibaba:preset('Alibaba Plan','alibaba',ali('token-plan.ap-southeast-1.maas.aliyuncs.com'),'',{aliases:'阿里云国际套餐'}),
  qwenCloudPlan:preset('Qwen Cloud Plan','qwen',ali('token-plan.maas.qwencloudapi.com')),
  qwenCloud:preset('Qwen Cloud','qwen',{},'',{regions:Object.fromEntries(areas.map(r=>[r,ali(`${r}.maas.qwencloudapi.com`)]))}),
  mistral:preset('Mistral','mistral',open('https://api.mistral.ai/v1'),'mistral-small-latest'),
  groq:preset('Groq','groq',open('https://api.groq.com/openai/v1')),
  bedrock:preset('Amazon Bedrock','bedrock',{},'',{aliases:'AWS',regions:bedrock(false),manual:true,auth:'bearer',hint:cloudHint}),
  mantle:preset('Bedrock Mantle','bedrock',{},'',{aliases:'Amazon AWS',regions:bedrock(true),auth:'bearer',hint:cloudHint}),
  azure:preset('Azure OpenAI','azure',open(''),'',{auth:'api-key',aliases:'微软 Microsoft',hint:'填写 Azure 资源地址，例如 https://资源名.openai.azure.com。模型 ID 填部署名称。'}),
  ollamaCloud:preset('Ollama Cloud','ollama',chat('https://ollama.com/v1','https://ollama.com')),
  nous:preset('Nous Portal','nous',chat('https://inference-api.nousresearch.com/v1')),
  perplexity:preset('Perplexity','perplexity',{},'',{aliases:'Sonar',regions:{'Orchestrator':chat('https://api.perplexity.ai/orchestrator/v1','https://api.perplexity.ai/orchestrator'),'Sonar':chat('https://api.perplexity.ai')}}),
  openrouter:relay('OpenRouter','openrouter',chat('https://openrouter.ai/api/v1','https://openrouter.ai/api')),
  silicon:relay('SiliconFlow','silicon',{}, {aliases:'硅基流动',regions:{'中国大陆':chat('https://api.siliconflow.cn/v1'),'国际':chat('https://api.siliconflow.com/v1')}}),
  vercel:relay('Vercel AI Gateway','vercel',open('https://ai-gateway.vercel.sh/v1','https://ai-gateway.vercel.sh')),
  gmi:relay('GMI Cloud','gmi',chat('https://api.gmi-serving.com/v1')),
  nebius:relay('Nebius','nebius',chat('https://api.tokenfactory.nebius.com/v1')),
  synthetic:relay('Synthetic','synthetic',chat('https://api.synthetic.new/openai/v1','https://api.synthetic.new/anthropic')),
  aiand:relay('ai&','aiand',chat('https://api.aiand.com/v1','https://api.aiand.com')),
  go:relay('OpenCode Go','opencode',open('https://opencode.ai/inference/go/openai/v1','https://opencode.ai/inference/go/anthropic')),
  zen:relay('OpenCode Zen','opencode',open('https://opencode.ai/zen/v1','https://opencode.ai/zen')),
  cline:relay('ClinePass','cline',chat('https://api.cline.bot/api/v1')),
  kilo:relay('Kilo Gateway','kilo',chat('https://api.kilo.ai/api/openrouter')),
  command:relay('Command Code','command',open('https://api.commandcode.ai/provider/v1','https://api.commandcode.ai/provider')),
  together:relay('Together AI','together',chat('https://api.together.xyz/v1')),
  fireworks:relay('Fireworks','fireworks',chat('https://api.fireworks.ai/inference/v1')),
  nexus:relay('Fireworks Nexus','fireworks',open('https://api.fireworks.ai/inference/v1','https://api.fireworks.ai/inference')),
  nvidia:relay('NVIDIA NIM','nvidia',chat('https://integrate.api.nvidia.com/v1')),
  modelscope:relay('ModelScope','modelscope',{}, {aliases:'魔搭',regions:{'中国大陆':open('https://api-inference.modelscope.cn/v1'),'国际':open('https://api-inference.modelscope.ai/v1')}}),
  aihubmix:relay('AiHubMix','aihubmix',chat('https://aihubmix.com/v1','https://aihubmix.com')),
  pipellm:relay('PipeLLM','pipellm',{...chat('https://api.pipellm.ai/openai/v1','https://api.pipellm.ai'),responses:'https://api.pipellm.ai/v1'}),
  ai302:relay('302.AI','ai302',chat('https://api.302.ai/v1','https://api.302.ai')),
  cherry:relay('CherryIN','cherry',open('https://open.cherryin.ai/v1','https://open.cherryin.ai')),
  yylx:relay('鱼鱼连线','yylx',chat('https://app.yylx.io/v1','https://app.yylx.io')),
  aigocode:relay('AIGoCode','aigocode',open('https://api.aigocode.dev/v1','https://api.aigocode.dev')),
  packy:relay('PackyAPI','packy',open('https://cf.api.fan/v1','https://cf.api.fan')),
  vercelJev:preset('Vercel Jev','vercel',{decision:'https://ai-gateway.vercel.sh/typesafe/v1'},'typesafe-ai/jev',{group:'relay',manual:true}),
  cloudflare:relay('Cloudflare Workers AI','cloudflare',chat('https://api.cloudflare.com/client/v4/accounts/{账号 ID}/ai/v1'),{hint:'请替换地址中的账号 ID，再填写有 Workers AI 权限的令牌。'}),
  magpie:preset('Magpie','magpie',{...open(magpieBase+'/v1',magpieBase),gemini:magpieBase+'/v1beta',decision:magpieBase+'/v1'},'',{group:'local',hint:'默认连接本机的 Magpie 网关，端口为 3425。使用网关分配的模型名或路由组。手机上的 127.0.0.1 指手机本身。'}),
  ollama:local('Ollama','ollama',chat('http://127.0.0.1:11434/v1','http://127.0.0.1:11434')),
  lmstudio:local('LM Studio','lmstudio',chat('http://127.0.0.1:1234/v1')),
  omlx:local('oMLX','omlx',open('http://127.0.0.1:8000/v1','http://127.0.0.1:8000')),
  gpustack:preset('GPUStack','gpustack',chat('http://127.0.0.1/v1'),'',{group:'local',hint:'使用 GPUStack 控制台签发的 API Token。'}),
  mlx:local('MLX-Serve','mlx',open('http://127.0.0.1:11234/v1','http://127.0.0.1:11234')),
  llama:preset('llama.cpp','llama',{},'',{group:'local',regions:{'llama-server · 8080':chat('http://127.0.0.1:8080/v1','http://127.0.0.1:8080'),'llama.cpp · 9931':chat('http://127.0.0.1:9931/v1','http://127.0.0.1:9931')}}),
  strata:local('Strata','strata',open('http://127.0.0.1:8080/v1','http://127.0.0.1:8080')),
  magnitude:local('Magnitude','magnitude',chat('http://127.0.0.1:10100/inference/v1','http://127.0.0.1:10100/inference/anthropic')),
  typesafe:decision('TypeSafe Jev','typesafe','https://api.typesafe.ai/v1','jev-latest'),
  bailianDecision:decision('Bailian Decision','bailian','','decision-model',{'Token Plan · 北京':{decision:`https://${bailian}/compatible-mode/v1`},...Object.fromEntries(areas.map(r=>['工作空间 · '+r,{decision:`https://{工作空间 ID}.${r}.maas.aliyuncs.com/compatible-mode/v1`}]))}),
  qwenDecision:decision('Qwen Decision','qwen','https://maas.qianwenaiapi.com/compatible-mode/v1','decision-model'),
  arkDecision:decision('Ark Decision','ark','https://ark.cn-beijing.volces.com/api/v1','doubao-seed-2-1-lite-260915'),
  perplexityDecision:preset('Perplexity Decider','perplexity',{decisions:'https://api.perplexity.ai/v1'},'pplx-decider-v1.3',{group:'decision',manual:true,hint:'使用 Decisions 选择题接口，请填写决策模型 ID。'}),
  custom:preset('自定义','custom',{openai:''},'',{group:'custom'}),
}
export type ProviderKey=keyof typeof presets
export const providerKeys=Object.keys(presets) as ProviderKey[]
export const extraServices=[{name:'Voyage AI',icon:icons.voyage,info:'只提供向量和重排，无法直接出牌'}]
export function activeRegion(p:Provider){
  const regions=presets[p.kind].regions
  return p.region&&Object.prototype.hasOwnProperty.call(regions,p.region)?p.region:Object.keys(regions).find(r=>Object.values(regions[r]).includes(p.url))??Object.keys(regions)[0]
}
export function needsKey(p:Provider){
  if(presets[p.kind].group!=='local'||p.kind==='gpustack')return true
  try{return !['localhost','127.0.0.1','[::1]'].includes(new URL(p.url).hostname)}catch{return true}
}
export function manualModel(p:Provider){
  if(presets[p.kind].manual||['decision','decisions'].includes(p.protocol))return true
  // Paid bundles either omit /models or list a different, separately billed catalog.
  return (p.kind==='baidu'||p.kind==='doubao')&&activeRegion(p)!=='按量计费'
}

const maker=(name:string,icon:keyof typeof icons,match:RegExp)=>({name,icon:icons[icon],match})
// Match the concrete model before an upstream namespace, e.g. azure/openai/gpt-4o,
// anthropic/claude… or an arbitrary relay/route prefix. Never request a logo URL.
export const vendors={
  anthropic:maker('Claude','anthropic',/claude|anthropic|克劳德/),
  openai:maker('OpenAI','openai',/open[-_. ]?ai|chatgpt|(?:^|[^a-z])gpt|codex|(?:^|[ ._-])o[134](?:$|[-_.]|mini)/),
  gemini:maker('Gemini','gemini',/gemini|gemma|google|谷歌/),
  deepseek:maker('DeepSeek','deepseek',/deep[-_ ]?seek|深度求索/),
  xai:maker('xAI','xai',/grok|^x[. _-]?ai(?:$|[-_ ])/),
  meta:maker('Meta','meta',/llama|^meta(?:[.-]|$)|^muse-/),
  kimi:maker('Kimi','kimi',/kimi|moonshot|月之暗面/),
  zhipu:maker('智谱','zhipu',/glm|zhipu|bigmodel|^z[.]?ai(?:$|-)|智谱/),
  minimax:maker('MiniMax','minimax',/mini[-_ ]?max|abab[-0-9]|海螺|稀宇/),
  stepfun:maker('StepFun','stepfun',/step(?:fun|[-_ ]?\d)|阶跃/),
  xiaomi:maker('MiMo','xiaomi',/xiaomi|mimo|小米/),
  longcat:maker('LongCat','longcat',/longcat|meituan|美团/),
  teleai:maker('TeleAI','teleai',/teleai|telechat|^xing\d|星辰/),
  baidu:maker('百度','baidu',/ernie|baidu|qianfan|文心/),
  tencent:maker('腾讯混元','hunyuan',/hunyuan|tencent|混元/),
  huawei:maker('华为','huawei',/pangu|huawei|盘古/),
  doubao:maker('豆包','doubao',/doubao|bytedance|volcengine|^seed[-_.]|^coze-|豆包/),
  qwen:maker('千问','qwen',/qwen|qwq|qvq|alibaba|bailian|qianwen|dashscope|千问|百炼|通义/),
  mistral:maker('Mistral','mistral',/mistral|mixtral|codestral|ministral|devstral|magistral|pixtral/),
  nous:maker('Nous','nous',/nousresearch|hermes/),
  perplexity:maker('Perplexity','perplexity',/perplexity|sonar|pplx-/),
  nvidia:maker('NVIDIA','nvidia',/nemotron|nvidia/),
  cohere:maker('Cohere','cohere',/cohere|command-r|command-a/),
  microsoft:maker('微软','microsoft',/microsoft|^phi[-._\d]/),
  amazon:maker('Amazon','bedrock',/^amazon|^nova[-_.]/),
  yi:maker('零一万物','yi',/^yi[-_.]|^01-ai/),
  baichuan:maker('百川','baichuan',/baichuan|百川/),
  typesafe:maker('TypeSafe','typesafe',/typesafe|^jev-/),
}
export type Vendor=keyof typeof vendors
export const vendorKeys=Object.keys(vendors) as Vendor[]
export function inferVendor(model:string,owner?:string):Vendor|undefined{
  const tags=(s:string)=>s.normalize('NFKC').toLowerCase().split(/[\/\\|:]+/).map(x=>x.trim()).filter(Boolean).reverse()
  const match=(id:string)=>{
    // A relay may prefix a different brand, e.g. openai-compatible-grok-4.
    // Remove only known route labels, keeping names like deepseek-r1-distill-qwen.
    const bare=id.replace(/^(?:(?:\[[^\]]+\]|【[^】]+】|\([^)]+\))\s*)+/,'')
    const clean=bare.replace(/^(?:openai(?:-compatible)?|anthropic|google|azure|aws|bedrock|vertex|openrouter)[\s._-]+/,'')
    for(const input of new Set([clean,bare,id])){
      let first:Vendor|undefined,at=Infinity
      for(const k of vendorKeys){
        const index=input.search(vendors[k].match)
        if(index>=0&&index<at){at=index;first=k}
      }
      if(first)return first
    }
  }
  for(const tag of tags(model)){const k=match(tag);if(k)return k}
  if(owner)for(const tag of tags(owner)){const k=match(tag);if(k)return k}
}
export function resolveBrand(p:Provider){
  const key=p.vendor??inferVendor(p.model)??p.modelVendor
  if(key&&Object.prototype.hasOwnProperty.call(vendors,key))return vendors[key]
  return {name:p.kind==='custom'?'自定义 AI':presets[p.kind].name,icon:presets[p.kind].icon}
}
