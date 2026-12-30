import { useEffect, useRef, useState } from 'react'
import { Bot, Check, ChevronLeft, ChevronRight, Eye, EyeOff, LoaderCircle, PencilLine, Plus, Search, ShieldCheck, Trash2, Zap } from 'lucide-react'
import { testProvider, endpoint, discoverModels, cleanKey, isGrok } from '../ai/client'
import { createProvider, desktop, native, localNames, mask, positions, presets, protocols, providerKeys, remember, tokenFor, type AIConfig, type Protocol, type Provider } from '../ai/providers'
import {activeRegion,extraServices,manualModel,needsKey,resolveBrand,vendorKeys,vendors,type Vendor,type AuthMode} from '../ai/catalog'
import {parseEndpoint,authFor,type ModelInfo} from '../ai/wire'
import './providers.css'
import { seats } from '../game/tiles'
import { Modal, Toggle } from './Controls'

interface Props {
  home: boolean
  config: AIConfig
  save: (v: AIConfig) => void
  close: () => void
  failures: Record<string,string>
  retry: (id:string)=>void
}
const places = ALL_GAMES?Array.from({length:9},(_,i)=>i):seats
const opponents = places.slice(1)
const groups=[['vendor','模型厂商','直连接口'],['relay','中转服务','多厂商模型'],['local','本地服务','在当前设备运行'],['decision','决策模型','从合法选项中选择']] as const
const categories=[['all','全部'],['vendor','厂商'],['relay','中转'],['local','本地'],['decision','决策']] as const
const available=(p:Provider)=>!needsKey(p)||!!tokenFor(p.id)
const authLabels={auto:'按协议自动选择',bearer:'Authorization · Bearer','x-api-key':'x-api-key','api-key':'api-key','x-goog-api-key':'x-goog-api-key',both:'x-api-key + Bearer'}
function originOf(url:string){try{return new URL(url).origin}catch{return ''}}
function requestPath(p:Provider,list=false){
  if(!p.url)return ''
  try{return endpoint({...p,model:p.model||'MODEL_ID'},list)}catch{return ''}
}

function ProviderForm({p,config,save,close,back,retry,source}:Props & {p:Provider;back:()=>void;source?:string}) {
  const existing = config.providers.some(q=>q.id===p.id)
  const [draft,set] = useState(p)
  const [token, setToken] = useState(()=>tokenFor(source??p.id))
  const tokenOrigin=useRef(originOf(p.url))
  const [show, reveal] = useState(false)
  const [error, fail] = useState('')
  const [busy, checking] = useState(false)
  const [ok, success] = useState(false)
  const [warning, warn] = useState('')
  const [entries,setModels]=useState<ModelInfo[]>([])
  const models=entries.map(m=>m.id)
  const [listing,fetching]=useState(false)
  const [confirm, del] = useState(false)
  const [binding, bind] = useState(()=>opponents.filter(i=>existing? config.seats[i]===p.id : i<4&&!config.seats[i]))
  const pending = useRef<AbortController | null>(null)
  const feedback = useRef<HTMLParagraphElement>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  useEffect(()=>{if (error || ok || warning) feedback.current?.scrollIntoView({block:'nearest'})},[error,ok,warning])
  const next = {...draft, url:draft.url.trim(),model:draft.model.trim(),name:draft.name.trim()||presets[p.kind].name}
  const spec=presets[p.kind],region=activeRegion(next),routes=spec.regions[region]
  const adjustable=p.kind==='custom'||p.kind==='magpie'
  const choices=(Object.keys(protocols) as Protocol[]).filter(k=>adjustable||routes[k]!==undefined||k===next.protocol)
  const brand=resolveBrand(next),path=requestPath(next)
  const decision=['decision','decisions'].includes(next.protocol)
  const manual=manualModel(next)
  const listPath=manual?'':requestPath(next,true)
  const update = (patch:Partial<Provider>) => {
    pending.current?.abort()
    if(patch.url!==undefined&&token&&tokenOrigin.current&&originOf(patch.url)!==tokenOrigin.current){
      setToken('');reveal(false);tokenOrigin.current=''
    }
    if(patch.url!==undefined||patch.protocol!==undefined||patch.auth!==undefined||!Object.keys(patch).length)setModels([])
    if(patch.url!==undefined&&patch.url!==draft.url)patch.modelVendor=undefined
    if(patch.model!==undefined&&patch.model!==draft.model)patch.modelVendor=patch.url===undefined?entries.find(m=>m.id===patch.model)?.vendor:undefined
    checking(false); fetching(false); fail(''); success(false); warn(''); set({...draft,...patch})
  }
  function chooseProtocol(protocol:Protocol){
    const useDefault=Object.values(routes).includes(draft.url)
    let url=useDefault?routes[protocol]:undefined
    if(!useDefault&&p.kind==='vertex'&&routes[protocol]){
      const base=draft.url.replace(/\/(?:publishers\/(google|anthropic)|endpoints\/openapi)\/?$/,'')
      if(base!==draft.url)url=base+({gemini:'/publishers/google',openai:'/endpoints/openapi',anthropic:'/publishers/anthropic'} as Partial<Record<Protocol,string>>)[protocol]
    }
    update({protocol,...(url?{url}:{})})
  }
  function chooseRegion(region:string){
    const nextRoutes=spec.regions[region]
    const protocol=nextRoutes[next.protocol]!==undefined?next.protocol:Object.keys(nextRoutes)[0] as Protocol
    update({region,protocol,url:nextRoutes[protocol]})
  }
  function enterUrl(url:string){
    const {protocol,model}=parseEndpoint(url)
    const detected=protocol&&(adjustable||choices.includes(protocol))
    update({url,...(detected?{protocol}:{}),...(detected&&model?{model}:{} )})
  }
  function valid() {
    try {endpoint(next)} catch(e) {fail((e as Error).message);return false}
    if ((!cleanKey(token)&&needsKey(next)) || /[^\x21-\x7e]/.test(cleanKey(token))) {fail('请填写有效的 API Token');return false}
    return true
  }
  async function discover(){
    if(needsKey(next)&&!cleanKey(token)){fail('请先填写 API Token，再获取可用模型');return}
    tokenOrigin.current=originOf(next.url)
    const controller=new AbortController()
    pending.current=controller
    fetching(true);fail('');success(false);warn('')
    try{
      const options=await discoverModels(next,token,controller.signal)
      if(controller.signal.aborted)return
      setModels(options)
      const selected=options.find(o=>o.id===next.model)??(!next.model&&options.length===1?options[0]:undefined)
      if(selected)set({...draft,model:selected.id,modelVendor:selected.vendor})
    }catch(e){if(!controller.signal.aborted)fail((e as Error).message)}
    finally{if(!controller.signal.aborted)fetching(false)}
  }
  async function test() {
    if (!valid()) return
    tokenOrigin.current=originOf(next.url)
    const controller = new AbortController()
    pending.current=controller
    checking(true); fail(''); success(false); warn('')
    try {
      const detail=await testProvider(next,token.trim(),controller.signal)
      if (!controller.signal.aborted){warn(detail);success(!detail)}
    } catch(e) {
      if (!controller.signal.aborted) fail((e as Error).message)
    } finally { if (!controller.signal.aborted) checking(false) }
  }
  async function apply(remove=false) {
    if (!remove && !valid()) return
    try {await remember(next,remove ? '' :cleanKey(token))} catch { fail('设备安全存储不可用，请取消记住 Token 后重试'); return }
    const providers = config.providers.filter(q=>q.id!==p.id)
    if(!remove) providers.unshift(next)
    save({providers, seats:places.map(i=>!remove && binding.includes(i) ? p.id : config.seats[i]===p.id ? '' : config.seats[i])})
    retry(p.id)
    back()
  }
  return <Modal close={close} icon={Bot} title={existing?'编辑供应商':'添加供应商'} className="provider-form narrow" footer={<>
    <button className="btn push" onClick={back}><ChevronLeft/>返回</button>
    <button className="btn" onClick={test} disabled={busy||listing}>{busy?<LoaderCircle className="spin"/>:<Zap/>}测试连接</button>
    <button className="btn gold" disabled={busy||listing} onClick={()=>apply()}><Check/>保存</button>
  </>}>
    <div className="provider-heading"><img src={spec.icon} alt=""/>{spec.name}
      <small>{spec.group==='custom'?'自定义中转站':groups.find(g=>g[0]===spec.group)?.[1]}</small>
    </div>
    {spec.hint&&<p className="spec-note">{spec.hint}</p>}
    <div className="form-grid">
      <label>供应商名称<input value={draft.name} maxLength={32} placeholder={p.kind==='custom'?'自定义（可选）':'供应商名称'} onChange={e=>update({name:e.target.value})}/></label>
      <label>接口协议<select value={draft.protocol} onChange={e=>chooseProtocol(e.target.value as Protocol)}>
        {choices.map(v=><option key={v} value={v}>{protocols[v]}</option>)}
      </select></label>
      {Object.keys(spec.regions).length>1&&<label className="wide">地区或套餐<select value={region} onChange={e=>chooseRegion(e.target.value)}>
        {Object.keys(spec.regions).map(k=><option key={k} value={k}>{k}</option>)}
      </select></label>}
      <label className="wide">API 地址<input autoComplete="off" spellCheck={false} value={draft.url} placeholder={p.kind==='azure'?'https://your-resource.openai.azure.com':'https://api.example.com/v1'} onChange={e=>enterUrl(e.target.value)} onBlur={()=>{if(token)tokenOrigin.current=originOf(draft.url)}}/></label>
      <div className={'wide model-picker'+(manual?' manual':'')}><label>模型 ID<input aria-label="模型 ID" autoComplete="off" value={draft.model} spellCheck={false} maxLength={240} placeholder={manual?'请填写真实模型 ID':'输入或获取可用模型'} onChange={e=>update({model:e.target.value})}/></label>
        {!manual&&<button className="btn" onClick={discover} disabled={listing||busy}>{listing&&<LoaderCircle className="spin"/>}获取模型</button>}
      </div>
      {manual&&!decision&&<small className="wide model-tip">当前接口没有可用的模型列表，请按控制台填写模型 ID。</small>}
      {listPath&&originOf(listPath)!==originOf(next.url)&&<small className="wide model-tip">获取模型时将使用厂商的统一列表地址 {listPath}。</small>}
      {models.length>0&&<label className="wide available-models">可用模型 · {models.length} 个<select aria-label="可用模型" value={models.includes(next.model)?next.model:''} onChange={e=>update({model:e.target.value})}>
        <option value="" disabled>请选择模型 ID</option>{models.map(id=><option key={id} value={id}>{id}</option>)}
      </select></label>}
      {!!next.model&&models.length>0&&!models.includes(next.model)&&<small className="wide model-tip">此 ID 不在返回的模型列表中。请用「获取模型」核对模型 ID。</small>}
      <label className="wide">API Token<span className="secret-field">
        <input spellCheck={false} autoComplete="off" aria-label="API Token" value={token} type={show?'text':'password'} placeholder={needsKey(next)?'粘贴你的 API Token':'本地服务可留空'} onChange={e=>{update({});tokenOrigin.current=originOf(draft.url);setToken(e.target.value)}}/>
        <button type="button" className="icon-btn" aria-label={show?'隐藏 Token':'显示 Token'} onClick={()=>reveal(!show)}>{show?<EyeOff/>:<Eye/>}</button>
      </span></label>
      <div className="wide brand-choice">
        <img src={brand.icon} alt=""/><span>对战头像<strong>{brand.name}</strong></span>
        <select aria-label="模型厂商" value={draft.vendor??''} onChange={e=>update({vendor:(e.target.value||undefined) as Vendor|undefined})}>
          <option value="">自动识别</option>{vendorKeys.map(k=><option value={k} key={k}>{vendors[k].name}</option>)}
        </select>
      </div>
      <details className="wide format-preview"><summary>请求格式 · {authLabels[authFor(next)]}</summary>
        <code>POST {path||'请核对 API 地址'}</code>
        {listPath&&<code>GET {listPath}</code>}
        <label>认证方式<select value={draft.auth??'auto'} onChange={e=>update({auth:e.target.value as AuthMode})}>
          {Object.entries(authLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select></label>
      </details>
    </div>
    {native ? <label className="remember"><input type="checkbox" checked={draft.remembered} onChange={e=>update({remembered:e.target.checked})}/>用 {desktop?'Windows':'Android'} 加密并在此设备记住 Token</label> : <small className="security-note"><ShieldCheck size={15}/>Token 仅保留在当前标签页会话中。</small>}
    {!decision&&<label className="remember"><input type="checkbox" aria-label="纯数字模式" checked={!!draft.numberOnly} onChange={e=>update({numberOnly:e.target.checked})}/>纯数字模式 · {isGrok(next)?'Grok 中转站出牌测试失败时可开启':'适用于不支持 JSON 的模型'}</label>}
    {!native&&!window.chuanmaServer&&<p className="note">若服务限制浏览器跨域请求，请使用应用版或随包提供的「启动本地网页版」。</p>}
    <h3 className="section-title">对战座位 <small>{ALL_GAMES?'前 3 席对应麻将右、对、左家及扑克 2～4 号位':'可多选'}</small></h3>
    <div className="bindings">{opponents.map(i=><label key={i} className={binding.includes(i)?'bound':''}>
      <input type="checkbox" checked={binding.includes(i)} onChange={e=>bind(e.target.checked ? [...binding,i]:binding.filter(k=>k!==i))}/>{positions[i]}
    </label>)}</div>
    {ALL_GAMES&&binding.length>0&&binding.every(i=>i>=4)&&<p className="provider-hint">已选座位只在扑克桌生效。玩麻将请勾选右家、对家或左家。</p>}
    {!binding.length&&<p className="provider-hint">尚未分配座位，可在保存后选择对战座位。</p>}
    <p className="note">测试或对战会向所填地址发送请求，可能产生 API 费用。请核实地址后再使用密钥。</p>
    {error && <p ref={feedback} className="error" role="alert">{error}</p>}
    {warning && <p ref={feedback} className="provider-hint" role="status">{warning}</p>}
    {ok && <p ref={feedback} className="success" role="status">已连接，模型返回了有效的操作编号。</p>}
    {existing && <div className="delete-row">{confirm ? <>删除配置和 Token？<button className="text-btn danger" onClick={()=>apply(true)}>确认删除</button><button className="text-btn" onClick={()=>del(false)}>取消</button></>:<button className="text-btn danger" onClick={()=>del(true)}><Trash2 size={15}/>删除供应商</button>}</div>}
  </Modal>
}

export function Providers(props:Props) {
  const {config,save,close,failures,retry}=props
  const [filter,search] = useState('')
  const [category,choose]=useState<typeof categories[number][0]>('all')
  const tools=useRef<HTMLDivElement>(null)
  const [editing,edit] = useState<Provider|null>(null)
  const [source,duplicate]=useState<string>()
  function select(group:typeof category){
    choose(group)
    if(tools.current?.parentElement)tools.current.parentElement.scrollTop=0
  }
  if (editing) return <ProviderForm {...props} save={value=>{search('');select('all');save(value)}} source={source} p={editing} back={()=>{edit(null);duplicate(undefined)}}/>
  const matches = (v:string) => v.toLowerCase().includes(filter.trim().toLowerCase())
  const items = config.providers.filter(p=>category==='all'&&matches(`${p.name} ${p.model} ${resolveBrand(p).name}`))
  const candidates = providerKeys.filter(k=>k!=='custom' && (category==='all'||presets[k].group===category) && matches(k+' '+presets[k].name+' '+presets[k].aliases))
  const extras=extraServices.filter(s=>(category==='all'||category==='vendor')&&matches(s.name))
  return <Modal close={close} icon={Bot} title="AI 供应商" className="providers-modal" footer={<>
    <span className="note push">未配置时由本地 AI 出牌</span><button className="btn gold" onClick={close}>{props.home?'返回大厅':'返回牌桌'}</button></>}>
    <div className="catalog-header" ref={tools}>
      <div className="provider-tools"><label className="search"><Search/><input type="search" value={filter} aria-label="查找供应商" placeholder="查找供应商" onChange={e=>{select('all');search(e.target.value)}}/></label>
        <button className="btn" onClick={()=>edit(createProvider('custom'))}><Plus/>自定义供应商</button>
      </div>
      <div className="catalog-categories" role="group" aria-label="供应商分类">{categories.map(([group,title])=>
        <button key={group} aria-pressed={category===group} onClick={()=>select(group)}>{title}</button>)}</div>
    </div>
    {items.length>0 && <div className="saved-providers">{items.map(p=><div className="provider-item" key={p.id}>
      <div className="provider-bar"><button className="edit-provider" onClick={()=>edit(p)}>
        <img src={resolveBrand(p).icon} alt=""/><span><b>{p.name}</b><small>{resolveBrand(p).name} · {p.model}</small></span><PencilLine size={15}/>
      </button><button className="text-btn copy-site" aria-label={'添加同站模型 '+p.name} onClick={()=>{
        duplicate(p.id);edit({...p,id:createProvider(p.kind).id,model:'',vendor:undefined,modelVendor:undefined,enabled:true})
      }}><Plus size={14}/>同站模型</button><span className="masked">{needsKey(p)?mask(tokenFor(p.id)):'本机'}</span><Toggle label={`启用${p.name}`} checked={p.enabled} set={enabled=>{
        if (enabled && !available(p)) {edit({...p,enabled});return}
        save({...config,providers:config.providers.map(q=>q.id===p.id?{...q,enabled}:q)})
        retry(p.id)
      }}/></div>
      {failures[p.id] && <p className="error">{failures[p.id]}，已切换到本地 AI <button className="text-btn" onClick={()=>retry(p.id)}>重试</button></p>}
      {!available(p) && <p className="error">本次会话需重新填写 Token <button className="text-btn" onClick={()=>edit(p)}>填写</button></p>}
    </div>)}</div>}
    {!filter && items.length>0 && <><h3 className="section-title">对战座位{ALL_GAMES&&<small>右、对、左家对应扑克 2～4 号位</small>}</h3>
      <div className="seat-selectors">{opponents.map(i=><label key={i}>{positions[i]}<select aria-label={`${positions[i]}模型`} value={config.seats[i]||''} onChange={e=>save({...config,seats:places.map(n=>n===i?e.target.value:config.seats[n]||'')})}>
        <option value="">{localNames[i]} · 本地 AI</option>{config.providers.map(p=><option key={p.id} value={p.id} disabled={!p.enabled||!available(p)}>{resolveBrand(p).name} · {p.model}{p.name!==resolveBrand(p).name&&` · ${p.name}`}{!p.enabled?'（已关闭）':''}</option>)}
      </select></label>)}</div></>}
    {groups.map(([key,title,subtitle])=>{
      const rows=candidates.filter(k=>presets[k].group===key)
      const others=key==='vendor'?extras:[]
      if(!rows.length&&!others.length)return null
      return <section key={key} className="catalog-section"><h3 className="section-title">{title} <small>{subtitle}</small></h3>
        <div className="preset-grid">{rows.map(k=><button key={k} data-provider={k} onClick={()=>edit(createProvider(k))}>
          <img src={presets[k].icon} alt=""/>{presets[k].name}<ChevronRight size={15}/>
        </button>)}{others.map(x=><span className="non-game-api" key={x.name} title={x.info}><img src={x.icon} alt=""/><span>{x.name}<small>仅向量与重排</small></span></span>)}</div>
      </section>
    })}
    {!candidates.length && !items.length && !extras.length && <p className="empty">未找到匹配项，可添加自定义供应商。</p>}
  </Modal>
}
