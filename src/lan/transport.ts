import { native,nativeRequest } from '../ai/providers'
import {RoomCore,type Setup,type Command,type Reply} from './core'

export const visitor=!!window.chuanmaGuest
export const canOpenRoom=!visitor&&(native||!!window.chuanmaServer)
export const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
const headers={'Content-Type':'application/json','X-Table-Client':'chuanma'}
async function post(path:string,request:object,keepalive=false){
  const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),7000)
  try{
    const res=await fetch(path,{method:'POST',headers,body:JSON.stringify(request),keepalive,signal:ctl.signal,redirect:'error',cache:'no-store',credentials:'omit'})
    if(!res.ok)throw new Error('网络错误')
    return await res.json()
  }finally{clearTimeout(timeout)}
}
async function bridge(action:string,data:object={}){
  const reply=native?JSON.parse(await nativeRequest(action,data)):await post('/api/room',{action,...data},action==='lanClose')
  if(reply.error)throw new Error(reply.error)
  return reply
}
export function parseInvite(input:string,code:string){
  const match=input.trim().match(/^(?:http:\/\/)?((?:\d{1,3}\.){3}\d{1,3})(?::(\d{5}))?\/?(?:#(\d{6}))?$/)
  if(!match||!/^(10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|127\.)/.test(match[1])||match[1].split('.').some(n=>Number(n)>255||String(Number(n))!==n))throw new Error('请粘贴邀请链接，或填写局域网地址和端口')
  const port=Number(match[2]||18337)
  if(port<18337||port>18356)throw new Error('请核对房间地址中的端口')
  const room=match[3]||code.trim()
  if(!/^\d{6}$/.test(room))throw new Error('请输入六位房间号')
  return {address:match[1]+':'+port,code:room}
}
export type RoomLink={host:boolean;code:string;addresses:string[];dispatch:(c:Command)=>Promise<Reply>;end:()=>void;dismiss?:()=>Promise<void>}
interface Packet{ticket:number;body:string}
type CloseAck={op:'ackClose';key:string}
type WireReply=Reply & {ackClose?:boolean}
export async function createHost(setup:Setup,name:string,avatar:number,onError:(e:string)=>void):Promise<RoomLink>{
  const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
  const core=new RoomCore(setup,code,name,avatar)
  const {addresses,key}=await bridge('lanOpen') as {addresses:string[];key:string}
  let closed=false
  const pendingClose=new Set<string>()
  let finishDismissal:(()=>void)|undefined
  const receive=(c:Command|CloseAck):WireReply=>{
    if(c?.op==='ackClose'){
      if(pendingClose.delete(c.key)&&!pendingClose.size)finishDismissal?.()
      return {ok:true}
    }
    const reply=core.dispatch(c)
    if(core.closed&&c?.key&&pendingClose.has(c.key))return {...reply,ackClose:true}
    return reply
  }
  async function serve(){
    let results:Packet[]=[],failures=0
    while(!closed){
      try{
        const packets:Packet[]=await bridge('lanSync',{key,results})
        if(closed)return
        results=packets.map(({ticket,body})=>{
          try{return {ticket,body:JSON.stringify(receive(JSON.parse(body)))}}
          catch{return {ticket,body:JSON.stringify({error:'无效的游戏请求'})}}
        })
        failures=0
      }catch{
        if(++failures>=3&&!closed){onError('房间服务已断开，请解散后重新建房');break}
        await new Promise(ok=>setTimeout(ok,550))
      }
    }
  }
  const ticker=setInterval(()=>core.tick(),130)
  void serve()
  let stop:Promise<unknown>|undefined
  const end=()=>{
    if(closed)return
    closed=core.closed=true;clearInterval(ticker);window.removeEventListener('pagehide',end)
    finishDismissal?.()
    stop=bridge('lanClose',{key}).catch(()=>{})
  }
  // WebViews can pause polling while rotating or rendering. Keep serving the
  // closing notice until each online guest acknowledges it, with a deadline
  // for disconnected guests and older clients. Page exit still closes at once.
  const dismiss=async()=>{
    core.closed=true
    for(const m of core.members)if(m.secret&&m.online&&!m.empty&&!m.bot)pendingClose.add(m.secret)
    if(pendingClose.size)await new Promise<void>(resolve=>{
      const timeout=setTimeout(()=>finishDismissal?.(),5000)
      finishDismissal=()=>{
        clearTimeout(timeout);pendingClose.clear();finishDismissal=undefined;resolve()
      }
    })
    end();await stop
  }
  window.addEventListener('pagehide',end)
  return {host:true,code,addresses,dispatch:async c=>core.dispatch(c,true),end,dismiss}
}
const guestSlot='cm.visitor.v3'
export type VisitorInfo={name:string;avatar:number;address:string;code:string;key:string}
export function lastVisit():VisitorInfo|undefined{
  try{
    const o=JSON.parse(sessionStorage.getItem(guestSlot)||'null')
    if(!o||visitor&&(o.address!==location.host||location.hash&&location.hash!==`#${o.code}`))return
    return {...o,...parseInvite(o.address,o.code)}
  }catch{return}
}
export function forget(){try{sessionStorage.removeItem(guestSlot)}catch{ /* storage can be disabled */ }}
export function createGuest(info:VisitorInfo):RoomLink{
  const {address,code,key,name,avatar}=info
  const send=async(body:Command|CloseAck):Promise<WireReply>=>native?
    JSON.parse(await nativeRequest('lanCall',{address,body:JSON.stringify(body)})):post('/table',body)
  const dispatch=async (c:Command):Promise<Reply>=>{
    const body={...c,key,...(c.op==='join'?{code,name,avatar,all:ALL_GAMES,dice:ALL_GAMES}:{})}
    const r=await send(body)
    if(c.op==='join'&&r.view){
      if(visitor&&location.hash!==`#${code}`)history.replaceState(null,'','#'+code)
      try{sessionStorage.setItem(guestSlot,JSON.stringify(info))}catch{/* continue in memory */}
    }
    if(r.gone){
      forget()
      if(r.ackClose)void send({op:'ackClose',key}).catch(()=>{})
    }
    return r
  }
  return {host:false,code,addresses:[address],dispatch,end:()=>{}}
}
