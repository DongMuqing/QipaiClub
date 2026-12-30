import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as wait} from 'node:timers/promises'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {strict as assert} from 'node:assert'
import {editions} from '../scripts/editions.mjs'
import {listen,mockApi,testToken} from './mock.mjs'

// Only the disposable Chuanma AVD is eligible. Never install on or reset a connected phone.
const serial='emulator-5586'
const binary=join(process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||resolve('.cache/android/sdk'),'platform-tools',process.platform==='win32'?'adb.exe':'adb')
const cmd=promisify(execFile)
const run=async args=>(await cmd(binary,['-s',serial,...args],{timeout:28000,maxBuffer:12*1024*1024,windowsHide:true,encoding:'buffer'})).stdout
const call=async(...args)=>(await run(args)).toString('utf8')
const shell=(...args)=>call('shell',...args)
assert.match(await call('emu','avd','name'),/^Chuanma\s+OK/)
const dir='.cache/android/results'
await mkdir(dir,{recursive:true})
const capture=async name=>writeFile(`${dir}/${name}.png`,await run(['exec-out','screencap','-p']))
const back=async()=>{await shell('input','keyevent','BACK');await wait(450)}
const readTree=async()=>{
  const xml=await call('exec-out','uiautomator','dump','/dev/tty')
  const rows=[]
  for(const [node] of xml.matchAll(/<node [^>]+>/g)){
    const attr=k=>node.match(new RegExp(' '+k+'="([^"]*)"'))?.[1]||''
    if(!attr('package').startsWith('cn.chuanma.'))continue
    const [l,t,r,b]=attr('bounds').match(/-?\d+/g).map(Number)
    const type=attr('class').split('.').at(-1)
    const text=attr('password')==='true'?'*':attr('text')
    if(text||type==='EditText')rows.push({type,text,x:(l+r)>>1,y:(t+b)>>1,visible:r>l&&b>t,checked:attr('checked')==='true'})
  }
  if(process.env.TRACE) console.log('读屏',xml.length,rows.length,xml.slice(-58))
  return rows
}
const find=async (name,matcher,n=9)=>{
  let all
  for(let i=0;i<n;i++){
    all=await readTree()
    if(process.env.TRACE)console.log('当前目标',String(name))
    const hit=matcher(all)
    if(hit)return hit
    await wait(900)
  }
  throw new Error(`找不到 ${name}。当前项目 ${all.filter(v=>v.type!=='EditText').map(v=>v.text).join(' | ').slice(0,685)}`)
}
const match=(value,name)=>name instanceof RegExp?name.test(value):value===name
const label=name=>find(name,list=>list.find(v=>match(v.text,name)))
const button=name=>find(name,list=>list.find(v=>v.visible&&v.type.endsWith('Button')&&match(v.text,name)))
const tap=async v=>{assert(v.visible);await shell('input','tap',String(v.x),String(v.y));await wait(300)}
const click=async name=>tap(await button(name))
// The room form can take more than one screen, especially with accessibility
// text scaling. Wait for scrolling to settle before reading tap coordinates.
const clickBelow=async name=>{
  for(let i=0;i<4;i++){
    const node=(await readTree()).find(v=>v.visible&&v.type.endsWith('Button')&&match(v.text,name))
    if(node&&node.y<1930)return tap(node)
    await shell('input','swipe','300','1670','300','410','590');await wait(1000)
  }
  await click(name)
}
const fill=async(index,text)=>{
  await tap(await find('输入框 '+index,list=>list.filter(v=>v.type==='EditText')[index]))
  await shell('input','text',text);await wait(420)
  if(/mInputShown=true/.test(await shell('dumpsys','input_method')))await back()
}
const start=async id=>{
  assert.match(await shell('am','start','-W','-n',`${id}/cn.chuanma.game.MainActivity`),/Status: ok/)
  await find('启动大厅',rows=>rows.some(v=>v.text==='AI 供应商'&&v.visible)&&
    !rows.some(v=>v.visible&&(v.text==='正在准备牌桌…'||v.text==='重新载入')),24)
}
const reset=async edition=>{
  const {name,androidId:id,out}=edition
  assert.match(await call('install','-r',join(out,name+'.apk')),/Success/)
  assert.match(await shell('pm','clear',id),/Success/)
  await start(id)
}

export {run,call,shell,wait,find,readTree,tap,back,capture,button,click,clickBelow,label,fill,start,reset}
