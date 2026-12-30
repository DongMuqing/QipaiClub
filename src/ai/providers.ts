import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg'
import kimi from '@lobehub/icons-static-svg/icons/kimi-color.svg'
import doubao from '@lobehub/icons-static-svg/icons/doubao-color.svg'
import xai from '@lobehub/icons-static-svg/icons/xai.svg'
import zhipu from '@lobehub/icons-static-svg/icons/zhipu-color.svg'
import silicon from '@lobehub/icons-static-svg/icons/siliconcloud-color.svg'
import minimax from '@lobehub/icons-static-svg/icons/minimax-color.svg'
import brand from '../art/brand.svg'


export const protocols = {openai: 'OpenAI 兼容', responses: 'OpenAI Responses', anthropic: 'Anthropic Messages', gemini: 'Gemini API'}
export type Protocol = keyof typeof protocols

function template(name: string, icon: string, url: string, model: string, protocol: Protocol = 'openai') {
  return { name, icon, url, model, protocol }
}
export const presets = {
  openai: template('OpenAI', openai, 'https://api.openai.com/v1', 'gpt-4o-mini'),
  anthropic: template('Anthropic', claude, 'https://api.anthropic.com/v1', 'claude-haiku-4-5', 'anthropic'),
  gemini: template('Google Gemini', gemini, 'https://generativelanguage.googleapis.com/v1beta', 'gemini-2.5-flash', 'gemini'),
  deepseek: template('DeepSeek', deepseek, 'https://api.deepseek.com/v1', 'deepseek-chat'),
  qwen: template('通义千问', qwen, 'https://dashscope.aliyuncs.com/compatible-mode/v1', 'qwen-plus'),
  kimi: template('Kimi', kimi, 'https://api.moonshot.cn/v1', 'moonshot-v1-8k'),
  doubao: template('豆包', doubao, 'https://ark.cn-beijing.volces.com/api/v3', ''),
  zhipu: template('智谱清言', zhipu, 'https://open.bigmodel.cn/api/paas/v4', 'glm-4-flash'),
  silicon: template('硅基流动', silicon, 'https://api.siliconflow.cn/v1', 'Qwen/Qwen2.5-7B-Instruct'),
  xai: template('xAI', xai, 'https://api.x.ai/v1', 'grok-3-mini'),
  minimax: template('MiniMax', minimax, 'https://api.minimaxi.com/v1', 'MiniMax-M2'),
  custom: template('自定义', brand, '', ''),
}
export type ProviderKey = keyof typeof presets
export const providerKeys = Object.keys(presets) as ProviderKey[]
export interface Provider {
  id: string
  kind: ProviderKey
  name: string
  url: string
  protocol: Protocol
  model: string
  // Undefined preserves the default for configurations created before v3.1.
  numberOnly?: boolean
  enabled: boolean
  remembered: boolean
}
export function createProvider(kind: ProviderKey): Provider {
  const { name, url, model, protocol } = presets[kind]
  const id = crypto.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
    const n=crypto.getRandomValues(new Uint8Array(1))[0] & 15
    return (c==='x'?n:(n&3)|8).toString(16)
  })
  return {id, kind, name: kind === 'custom' ? '' : name, url, model, protocol, enabled: true, remembered: false }
}
export type AIConfig = { providers: Provider[]; seats: string[] }
// Older installations may have a preset that has since been retired.
export function migrateAI(config:AIConfig):AIConfig {
  return {...config,providers:config.providers.map(p=>Object.prototype.hasOwnProperty.call(presets,p.kind)?p:{...p,kind:'custom',name:'自定义供应商'})}
}
export const defaultAI: AIConfig = { providers: [], seats: ['', '', '', ''] }
export const localNames = ['我','赤霄','凝霜','青羽','暮铃','澜舟','绯瑶','云岚','夜翎']
export const portraitNames = ['竹音',...localNames.slice(1)]
export const positions = ['自己','右家','对家','左家','5 号位','6 号位','7 号位','8 号位','9 号位']
export function assigned(ai: AIConfig, s: number) {
  return s === 0 ? undefined : ai.providers.find(p => p.id === ai.seats[s] && p.enabled)
}
export interface Identity { portrait?: number; name: string; icon?: string; description: string; provider?: Provider; human?:boolean; offline?:boolean }
export function namesBySeat(ids: Identity[]) {
  return ids.map((who,i)=>ids.some((other,j)=>i!==j && other.name===who.name) ? `${ids.length===4?positions[i]:(i+1)+'号'}·${who.name}` : who.name)
}

export function identity(ai: AIConfig, s: number, failures: Record<string,string>, myName: string): Identity {
  if (s === 0) return { name: myName, description: '玩家' }
  const provider = assigned(ai, s)
  if (!provider || failures[provider.id] || !tokenFor(provider.id)) {
    return { name: localNames[s], description: provider ? '本地接管' : '本地 AI' }
  }
  const name = provider.name === 'Google Gemini' ? 'Gemini' : provider.name === 'Anthropic' ? 'Claude' : provider.name
  return { name, icon: presets[provider.kind].icon, description: provider.model, provider }
}

const bridge = typeof window !== 'undefined' && window.location.hostname === 'mahjong.localhost' ? window.chrome?.webview : undefined
export const desktop = !!bridge
const phone = typeof window !== 'undefined' && window.location.hostname === 'mahjong.localhost' ? window.ChuanmaAndroid : undefined
export const android = !!phone
export const native = desktop || android
const pending = new Map<number, {resolve:(v:string)=>void; reject:(e:Error)=>void}>()
let serial = 0
function receive({id, result, error}:{id:number;result:string;error?:string}) {
  const entry = pending.get(id)
  if (!entry) return
  pending.delete(id)
  if (error) entry.reject(new Error(error))
  else entry.resolve(result)
}
bridge?.addEventListener('message',event=>receive(event.data))
if (phone) window.onNativeResult=receive
function post(data:object) {
  if (phone) phone.postMessage(JSON.stringify(data))
  else bridge?.postMessage(data)
}
export async function nativeRequest(action: string, params: object, signal?: AbortSignal) {
  if (!native) throw new Error('应用连接不可用')
  const id = ++serial
  return new Promise<string>((resolve, reject) => {
    const cancel = () => {
      if (!pending.delete(id)) return
      post({ action: 'cancel', id })
      reject(new Error('请求已取消'))
    }
    pending.set(id, { resolve, reject })
    if (signal?.aborted) { cancel(); return }
    signal?.addEventListener('abort', cancel, { once: true })
    post({ action, id, ...params })
  })
}

// Provider metadata lives in localStorage. A browser token lives only in its
// tab session. Persistent desktop secrets are opt-in and protected by DPAPI.
const tokens = new Map<string, string>()
const key = (id: string) => `cm.token.${id}`
export function tokenFor(id: string) {
  try { return tokens.get(id) || sessionStorage.getItem(key(id)) || '' }
  catch { return tokens.get(id) || '' }
}
export async function remember(provider: Provider, token: string) {
  const { id, url, remembered } = provider
  if (native) await nativeRequest(remembered && token ? 'store' : 'remove', { key: id, url, token })
  tokens.set(id, token)
  try {
    if (token && !native) sessionStorage.setItem(key(id), token)
    else sessionStorage.removeItem(key(id))
  } catch { /* Private tab with unavailable storage. Keep in memory. */ }
}
export async function loadSecrets(ai: AIConfig) {
  if (native) await Promise.all(ai.providers.filter(p => p.remembered).map(async p => {
    try { tokens.set(p.id, await nativeRequest('load', { key: p.id, url: p.url })) }
    catch { tokens.delete(p.id) }
  }))
}

export function mask(token: string) {
  return !token ? '未填 Token' : token.length < 10 ? '••••••••' : `${token.slice(0, 3)}••••${token.slice(-4)}`
}
