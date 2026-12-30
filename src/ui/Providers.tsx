import { useEffect, useRef, useState } from 'react'
import { Bot, Check, ChevronLeft, ChevronRight, Eye, EyeOff, LoaderCircle, PencilLine, Plus, Search, ShieldCheck, Trash2, Zap } from 'lucide-react'
import { testProvider, endpoint, listModels, cleanKey, isGrok } from '../ai/client'
import { createProvider, desktop, native, localNames, mask, positions, presets, protocols, providerKeys, remember, tokenFor, type AIConfig, type Protocol, type Provider } from '../ai/providers'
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

function ProviderForm({p,config,save,close,back,retry}:Props & {p:Provider;back:()=>void}) {
  const existing = config.providers.some(q=>q.id===p.id)
  const [draft,set] = useState(p)
  const [token, setToken] = useState(()=>tokenFor(p.id))
  const [show, reveal] = useState(false)
  const [error, fail] = useState('')
  const [busy, checking] = useState(false)
  const [ok, success] = useState(false)
  const [warning, warn] = useState('')
  const [models,setModels]=useState<string[]>([])
  const [listing,fetching]=useState(false)
  const [confirm, del] = useState(false)
  const [binding, bind] = useState(()=>opponents.filter(i=>existing? config.seats[i]===p.id : i<4&&!config.seats[i]))
  const pending = useRef<AbortController | null>(null)
  const feedback = useRef<HTMLParagraphElement>(null)
  useEffect(()=>()=>pending.current?.abort(),[])
  useEffect(()=>{if (error || ok || warning) feedback.current?.scrollIntoView({block:'nearest'})},[error,ok,warning])
  const next = {...draft, url:draft.url.trim(),model:draft.model.trim(),name:draft.name.trim()}
  const update = (patch:Partial<Provider>) => {
    pending.current?.abort()
    if(patch.url!==undefined||patch.protocol!==undefined||!Object.keys(patch).length)setModels([])
    checking(false); fetching(false); fail(''); success(false); warn(''); set({...draft,...patch})
  }
  function valid() {
    if (!next.name) {fail('请填写供应商名称');return false}
    try {endpoint(next)} catch(e) {fail((e as Error).message);return false}
    if (!cleanKey(token) || /[^\x21-\x7e]/.test(cleanKey(token))) {fail('请填写有效的 API Token');return false}
    return true
  }
  async function discover(){
    if(!cleanKey(token)){fail('请先填写 API Token，再获取可用模型');return}
    const controller=new AbortController()
    pending.current=controller
    fetching(true);fail('');success(false);warn('')
    try{
      const options=await listModels(next,token,controller.signal)
      if(controller.signal.aborted)return
      setModels(options)
      if (!next.model && options.length===1)set({...next,model:options[0]})
    }catch(e){if(!controller.signal.aborted)fail((e as Error).message)}
    finally{if(!controller.signal.aborted)fetching(false)}
  }
  async function test() {
    if (!valid()) return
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
    <div className="provider-heading"><img src={presets[p.kind].icon} alt=""/>{presets[p.kind].name}</div>
    <div className="form-grid">
      <label>供应商名称<input value={draft.name} maxLength={32} placeholder="我的模型" onChange={e=>update({name:e.target.value})}/></label>
      <label>接口协议<select value={draft.protocol} onChange={e=>update({protocol:e.target.value as Protocol})}>
        {Object.entries(protocols).map(([v,n])=><option key={v} value={v}>{n}</option>)}
      </select></label>
      <label className="wide">API 地址<input autoComplete="off" spellCheck={false} value={draft.url} placeholder="https://api.example.com/v1" onChange={e=>{
        if (existing && draft.url===p.url && token===tokenFor(p.id)) setToken('')
        update({url:e.target.value})
      }}/></label>
      <div className="wide model-picker"><label>模型 ID<input aria-label="模型 ID" autoComplete="off" value={draft.model} spellCheck={false} placeholder="输入或获取可用模型" onChange={e=>update({model:e.target.value})}/></label>
        <button className="btn" onClick={discover} disabled={listing||busy}>{listing&&<LoaderCircle className="spin"/>}获取模型</button>
      </div>
      {models.length>0&&<label className="wide available-models">可用模型 · {models.length} 个<select aria-label="可用模型" value={models.includes(next.model)?next.model:''} onChange={e=>update({model:e.target.value})}>
        <option value="" disabled>请选择模型 ID</option>{models.map(id=><option key={id} value={id}>{id}</option>)}
      </select></label>}
      {!!next.model&&models.length>0&&!models.includes(next.model)&&<small className="wide model-tip">此 ID 不在返回的模型列表中。请用「获取模型」核对模型 ID。</small>}
      <label className="wide">API Token<span className="secret-field">
        <input spellCheck={false} autoComplete="off" aria-label="API Token" value={token} type={show?'text':'password'} placeholder="粘贴你的 API Token" onChange={e=>{update({});setToken(e.target.value)}}/>
        <button type="button" className="icon-btn" aria-label={show?'隐藏 Token':'显示 Token'} onClick={()=>reveal(!show)}>{show?<EyeOff/>:<Eye/>}</button>
      </span></label>
    </div>
    {native ? <label className="remember"><input type="checkbox" checked={draft.remembered} onChange={e=>update({remembered:e.target.checked})}/>用 {desktop?'Windows':'Android'} 加密并在此设备记住 Token</label> : <small className="security-note"><ShieldCheck size={15}/>Token 仅保留在当前标签页会话中。</small>}
    <label className="remember"><input type="checkbox" aria-label="纯数字模式" checked={!!draft.numberOnly} onChange={e=>update({numberOnly:e.target.checked})}/>纯数字模式 · {isGrok(next)?'Grok 中转站出牌测试失败时可开启':'适用于不支持 JSON 的模型'}</label>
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
  const [editing,edit] = useState<Provider|null>(null)
  if (editing) return <ProviderForm {...props} p={editing} back={()=>edit(null)}/>
  const matches = (v:string) => v.toLowerCase().includes(filter.trim().toLowerCase())
  const items = config.providers.filter(p=>matches(`${p.name} ${p.model}`))
  const candidates = providerKeys.filter(k=>k!=='custom' && matches(k+' '+presets[k].name))
  return <Modal close={close} icon={Bot} title="AI 供应商" className="providers-modal" footer={<>
    <span className="note push">未配置时由本地 AI 出牌</span><button className="btn gold" onClick={close}>{props.home?'返回大厅':'返回牌桌'}</button></>}>
    <div className="provider-tools"><label className="search"><Search/><input type="search" value={filter} aria-label="查找供应商" placeholder="查找供应商" onChange={e=>search(e.target.value)}/></label>
      <button className="btn" onClick={()=>edit(createProvider('custom'))}><Plus/>自定义供应商</button>
    </div>
    {items.length>0 && <div className="saved-providers">{items.map(p=><div className="provider-item" key={p.id}>
      <div className="provider-bar"><button className="edit-provider" onClick={()=>edit(p)}>
        <img src={presets[p.kind].icon} alt=""/><span><b>{p.name}</b><small>{new URL(p.url).hostname} · {p.model}</small></span><PencilLine size={15}/>
      </button><span className="masked">{mask(tokenFor(p.id))}</span><Toggle label={`启用${p.name}`} checked={p.enabled} set={enabled=>{
        if (enabled && !tokenFor(p.id)) {edit({...p,enabled});return}
        save({...config,providers:config.providers.map(q=>q.id===p.id?{...q,enabled}:q)})
        retry(p.id)
      }}/></div>
      {failures[p.id] && <p className="error">{failures[p.id]}，已切换到本地 AI <button className="text-btn" onClick={()=>retry(p.id)}>重试</button></p>}
      {!tokenFor(p.id) && <p className="error">本次会话需重新填写 Token <button className="text-btn" onClick={()=>edit(p)}>填写</button></p>}
    </div>)}</div>}
    {!filter && <><h3 className="section-title">对战座位{ALL_GAMES&&<small>右、对、左家对应扑克 2～4 号位</small>}</h3>
      <div className="seat-selectors">{opponents.map(i=><label key={i}>{positions[i]}<select aria-label={`${positions[i]}模型`} value={config.seats[i]||''} onChange={e=>save({...config,seats:places.map(n=>n===i?e.target.value:config.seats[n]||'')})}>
        <option value="">{localNames[i]} · 本地 AI</option>{config.providers.map(p=><option key={p.id} value={p.id} disabled={!p.enabled||!tokenFor(p.id)}>{p.name} · {p.model}{!p.enabled?'（已关闭）':''}</option>)}
      </select></label>)}</div></>}
    <h3 className="section-title">添加供应商 <small>选择服务商并填写 API Token</small></h3>
    <div className="preset-grid">{candidates.map(k=><button key={k} onClick={()=>edit(createProvider(k))}>
      <img src={presets[k].icon} alt=""/>{presets[k].name}<ChevronRight size={15}/>
    </button>)}</div>
    {!candidates.length && !items.length && <p className="empty">未找到匹配项，可添加自定义供应商。</p>}
  </Modal>
}
