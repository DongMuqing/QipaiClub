import {roomControl,stopRoom} from './lan.mjs'
import http from 'node:http'
import https from 'node:https'
import { readFile } from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'

const edition='full'
const localFile=process.argv.includes('--portable')
const port=Number(process.env.PORT||5173)
const host='127.0.0.1'
const dev=process.argv.includes('--dev')
const allowed = new Set(['content-type','authorization','x-api-key','anthropic-version','x-goog-api-key','api-key','ark-beta-systemone-api','anthropic-dangerous-direct-browser-access'])

// Local development and preview only. Accept model requests only from our own
// page, forward no cookies, allow only model endpoint POSTs, never redirect.
async function relay(req,res){
  if(req.headers.origin!==`http://${req.headers.host}` || req.headers['x-table-client']!=='chuanma' || req.headers['content-type']!=='application/json'){
    res.writeHead(403).end();return
  }
  let raw=''
  req.setEncoding('utf8')
  for await (const chunk of req){raw+=chunk;if(raw.length>128*1024){res.writeHead(413).end();return}}
  const {url,headers,body,method='POST'}=JSON.parse(raw)
  const dest=new URL(url)
  const loopback=['localhost','127.0.0.1','[::1]'].includes(dest.hostname)
  if(!(dest.protocol==='https:'||loopback&&dest.protocol==='http:')||dest.username||dest.password||dest.hash||dest.search||
     !(method==='GET'?dest.pathname.endsWith('/models'):method==='POST'&&/(\/chat\/completions|\/responses|\/messages|:generateContent|:rawPredict|\/systemone|\/decisions)$/.test(dest.pathname))||!Object.keys(headers).every(k=>allowed.has(k.toLowerCase()))||
     typeof body!=='string'||headers['Content-Type']!=='application/json'){
    res.writeHead(400).end();return
  }
  if(method==='POST')JSON.parse(body)
  const api=(dest.protocol==='https:'?https:http).request(dest,{method,headers:{...headers,'User-Agent':'Chuanma/3.4'},timeout:54000},response=>{
    const status=response.statusCode??502
    if(status>=300&&status<400){response.resume();res.writeHead(502).end();return}
    const chunks=[];let size=0
    response.on('data',b=>{size+=b.length;if(size>1024*1024) api.destroy(new Error('too large'));else chunks.push(b)})
    response.on('end',()=>{if(!res.writableEnded) res.writeHead(status,{'Content-Type':'application/json'}).end(Buffer.concat(chunks))})
    response.on('error',()=>{if(!res.writableEnded)res.writeHead(502).end()})
  })
  res.on('close',()=>api.destroy())
  api.on('timeout',()=>{res.writeHead(504).end();api.destroy()})
  api.on('error',()=>{if(!res.writableEnded)res.writeHead(502).end()})
  api.end(method==='POST'?body:undefined)
}
const bundle=dev?(await import('./build.mjs')).bundle:null
const load=()=>dev?bundle(edition):readFile(localFile?new URL('./棋牌小馆.html',import.meta.url):`dist/${edition}/index.html`,'utf8')
export const app=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('X-Content-Type-Options','nosniff')
  if (![`${host}:${req.socket.localPort}`,`localhost:${req.socket.localPort}`].includes(req.headers.host)) {res.writeHead(403).end();return}
  if(req.url==='/api/room'&&req.method==='POST'){await roomControl(req,res,load);return}
  if(req.url==='/api/move'&&req.method==='POST'){
    try{await relay(req,res)}catch{res.writeHead(400).end()}
    return
  }
  if(!['GET','HEAD'].includes(req.method)||!['/','/index.html'].includes(req.url.split('?')[0])){res.writeHead(404).end();return}
  try {
    const html=(await load()).replace('/*SERVER*/','window.chuanmaServer=true;')
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
  }catch(e){console.error(e.message);res.writeHead(500).end('Please run npm run build first.')}
})
app.on('close',stopRoom)
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const launch=process.argv.includes('--open')
  const opened=()=>{
    const url=`http://${host}:${app.address().port}/`
    console.log(`棋牌小馆 ${url}\n关闭本窗口或按 Ctrl+C 停止本地服务。`)
    if (launch && process.platform==='win32') {
      const helper=spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'})
      helper.once('error',()=>console.log('可将上面的地址复制到浏览器中打开。'))
      helper.unref()
    }
  }
  app.once('error',error=>{
    if (launch && error.code==='EADDRINUSE') app.listen(0,host)
    else throw error
  })
  app.once('listening',opened)
  app.listen(port,host)
}
