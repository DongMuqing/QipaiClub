// Small room transport. Only the separate, explicitly opened port accepts LAN clients.
// The game runs on the host device and returns a different redacted view to each request.
import {networkInterfaces} from 'node:os'
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {isIPv4} from 'node:net'

const localIp=ip=>isIPv4(ip)&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|127\.)/.test(ip)
async function read(req,max){
  if(req.headers['content-type']!=='application/json'||req.headers['x-table-client']!=='chuanma'||
     req.headers.origin!==`http://${req.headers.host}`)throw new Error('本机校验未通过')
  let body=''
  req.setEncoding('utf8')
  for await(const part of req){body+=part;if(body.length>max)throw new Error('请求太大')}
  return body
}
function send(res,v,code=200){
  if(res.writableEnded||res.destroyed)return
  const data=typeof v==='string'?v:JSON.stringify(v)
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(data),'Cache-Control':'no-store'}).end(data)
}
class Listener {
  constructor(html){
    this.key=randomBytes(20).toString('hex')
    this.responses=new Map();this.queue=[];this.ticket=0;this.touch=Date.now()
    this.page=Buffer.from(html.replace('/*SERVER*/','window.chuanmaGuest=true;'))
    this.server=createServer({maxHeaderSize:16384},(req,res)=>this.accept(req,res))
    this.server.maxConnections=60;this.server.requestTimeout=6000;this.server.headersTimeout=6000;this.server.keepAliveTimeout=2500
    this.server.on('connection',s=>s.setTimeout(8500,()=>s.destroy()))
  }
  async start(){
    for(let i=18337;i<=18356;i++){
      const ok=await new Promise((ok,fail)=>{
        const err=e=>{this.server.removeListener('listening',up);if(e.code==='EADDRINUSE')ok(false);else fail(e)}
        const up=()=>{this.server.removeListener('error',err);ok(true)}
        this.server.once('error',err);this.server.once('listening',up);this.server.listen(i,'0.0.0.0')
      })
      if(ok){this.port=i;break}
    }
    if(!this.port)throw new Error('房间端口已占用')
    const ips=Object.values(networkInterfaces()).flat().filter(x=>!x.internal&&localIp(x.address)).map(x=>x.address)
    ips.sort((a,b)=>Number(b.startsWith('192.168.'))-Number(a.startsWith('192.168.')))
    this.watch=setInterval(()=>{if(Date.now()-this.touch>30000)this.close()},3000)
    return {key:this.key,addresses:[...new Set([...ips,'127.0.0.1'])].map(ip=>`${ip}:${this.port}`)}
  }
  async accept(req,res){
    const [ip,port]=(req.headers.host||'').split(':')
    res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store')
    if(!localIp(req.socket.remoteAddress)||!localIp(ip)||port!==String(this.port)){send(res,{},403);return}
    if(req.url==='/'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(this.page);return}
    if(req.url!=='/table'||req.method!=='POST'){send(res,{},404);return}
    try{
      const body=await read(req,4096)
      if(this.responses.size>=40||this.queue.length>=40){send(res,{},429);return}
      const ticket=++this.ticket
      const timeout=setTimeout(()=>{this.responses.delete(ticket);send(res,{},503)},5000)
      res.on('close',()=>{clearTimeout(timeout);this.responses.delete(ticket)})
      this.responses.set(ticket,res);this.queue.push({ticket,body});this.flush?.()
    }catch{send(res,{},403)}
  }
  sync(results){
    this.touch=Date.now()
    for(const {ticket,body} of results){const res=this.responses.get(ticket);if(res){this.responses.delete(ticket);send(res,body)}}
    this.flush?.()
    return new Promise(resolve=>{
      const timer=setTimeout(()=>this.flush?.(),1150)
      this.flush=()=>{clearTimeout(timer);this.flush=undefined;resolve(this.queue.splice(0,12))}
      if(this.queue.length)this.flush()
    })
  }
  close(){
    clearInterval(this.watch);this.flush?.()
    for(const res of this.responses.values())send(res,{error:'房间已解散',gone:true})
    this.responses.clear();this.server.close();if(this===room)room=null
  }
}
let room
export async function roomControl(req,res,load){
  try{
    const {action,key,results}=JSON.parse(await read(req,1500000))
    if(action==='lanOpen'){
      if(room){send(res,{error:'已有房间运行，请先在原窗口解散房间'});return}
      const listener=new Listener(await load())
      if(room){send(res,{error:'已有房间运行'});return}
      room=listener
      try{send(res,await room.start())}catch{listener.close();send(res,{error:'无法开启局域网，请检查端口或网络权限'})}
    }else if(!room||key!==room.key)send(res,{error:'房间服务已关闭，请重新建房'})
    else if(action==='lanClose'){room.close();send(res,{ok:true})}
    else if(action==='lanSync'&&Array.isArray(results))send(res,await room.sync(results))
    else send(res,{},400)
  }catch{send(res,{},403)}
}
export const stopRoom=()=>room?.close()
