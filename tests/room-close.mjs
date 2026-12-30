import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {setTimeout as delay} from 'node:timers/promises'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'
import {listen} from './mock.mjs'

// Reproduce a mobile WebView pausing for longer than two polling intervals
// while a desktop host closes the table. All traffic stays on loopback.
const base=await listen(app),browser=await chromium.launch({channel:'chrome',headless:true})
const makePage=async()=>{
  const page=await browser.newPage({reducedMotion:'reduce'})
  page.setDefaultTimeout(11000)
  return page
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const host=await makePage()
async function invite(){
  await click(host,'创建房间');await click(host,'开设房间')
  const url=new URL(await host.locator('.lan-invite code').innerText())
  url.hostname='127.0.0.1'
  return url.href
}
async function join(p,url){
  await p.goto(url);await click(p,'进入房间');await click(p,'准备')
}
async function dismiss(){
  await click(host,'解散房间');await click(host,'确认解散')
}
const gone=async p=>{
  await p.getByRole('alert').filter({hasText:'房间已解散'}).waitFor({timeout:7500})
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('cm.visitor.v3')),null)
}
try{
  await host.goto(base)
  const address=await invite(),normal=await makePage(),slow=await makePage()
  await join(normal,address);await join(slow,address)
  let paused=false,resume
  const blocked=new Promise(ok=>{resume=ok})
  let reached
  const held=new Promise(ok=>{reached=ok})
  const acknowledged=slow.waitForRequest(req=>req.url().endsWith('/table')&&req.postDataJSON()?.op==='ackClose')
  await slow.route('**/table',async route=>{
    if(!paused&&route.request().postDataJSON().op==='sync'){
      paused=true;reached();await blocked
    }
    await route.continue()
  })
  try{
    await Promise.race([held,delay(4000)])
    assert(paused,'expected a guest sync request')
    await dismiss();await gone(normal);await delay(1700)
  }finally{resume()}
  await Promise.all([gone(slow),acknowledged])
  // Acknowledged guests should release the room before the offline deadline.
  await host.locator('.lobby').waitFor({timeout:2500})
  console.log('✓ 两位客席分别收到解散通知，延迟超过 1.7 秒的客席也会清除旧座位')
  await normal.close();await slow.close()
  const next=await invite(),absent=await makePage()
  await join(absent,next);await absent.close()
  await dismiss();await host.locator('.lobby').waitFor({timeout:9200})
  const fresh=await invite();assert(fresh.startsWith('http://127.0.0.1:'))
  await dismiss();await host.locator('.lobby').waitFor({timeout:3000})
  console.log('✓ 离线客席不会无限阻塞房主，关闭后可重新开房，空房可立即解散')
}finally{stopRoom();app.close();await browser.close()}
