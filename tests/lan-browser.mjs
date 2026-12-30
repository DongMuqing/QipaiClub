import {pick} from './pick.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {app} from '../scripts/server.mjs'
import {listen} from './mock.mjs'
import {stopRoom} from '../scripts/lan.mjs'
const dir='.cache/lan-web'
await mkdir(dir,{recursive:true})
const url=await listen(app)
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
const btn=(page,name)=>page.getByRole('button',{name,exact:true})
const click=(page,name)=>btn(page,name).click()
const shot=(page,key)=>page.screenshot({path:`${dir}/${key}.png`})
const make=async(width=1280,height=860)=>{
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
  p.setDefaultTimeout(12500)
  p.on('pageerror',e=>errors.push(e.message))
  return p
}
const host=await make(),phone=await make(390,844)
const responseErrors=[]
let nPackets=0
phone.on('response',async r=>{
  if(!r.url().endsWith('/table')||!r.ok())return
  let res
  try{res=await r.json()}catch{return}
  const t=res?.view?.table
  if(!t)return
  try{
    nPackets++
    assert(!JSON.stringify(res).includes('secret'));assert(!JSON.stringify(res).includes('token'))
    if(t.g){
      assert(t.g.wall.every(n=>n===-1))
      if(t.g.phase!=='finished')for(const p of t.g.players.slice(1))if(!p.win){assert(p.hand.every(c=>c===-1));assert(!p.received.length&&!p.sent.length)}
    }else{
      assert.deepEqual(t.p.pack,[]);assert.deepEqual(t.p.burns,[])
      for(const [i,p] of t.p.people.entries())if(!p.show&&(i!==0||!p.seen&&t.p.street!=='done'))assert(p.cards.every(c=>c===-1))
    }
  }catch(e){responseErrors.push(e.message)}
})
try{
  for(const [game,count] of [['四川麻将',4],['炸金花',8],['德州扑克',9]]){
    await host.goto(url);await click(host,'创建房间')
    await host.getByLabel('我的昵称').fill('竹影')
    if(game!=='四川麻将'){await click(host,game);await click(host,count+' 人桌')}
    await pick(host.getByLabel('真人席位'),'2')
    await host.getByLabel('初始金币').fill('8888')
    await host.getByLabel('连续局数').fill('1')
    await shot(host,'create-'+count);await click(host,'开设房间');await host.locator('.lan-invite code').waitFor()
    const address=await host.locator('.lan-invite code').innerText()
    const target=new URL(address);target.hostname='127.0.0.1'
    assert.equal((await fetch(new URL('/api/move',target))).status,404)
    await phone.goto(target.href);await phone.waitForFunction(pin=>document.querySelector('.room-pin')?.value===pin,target.hash.slice(1))
    await phone.getByLabel('我的昵称').fill('听松');await click(phone,'头像 5')
    await click(phone,'进入房间');await btn(phone,'准备').waitFor();await click(phone,'准备');await host.waitForFunction(()=>!document.querySelector('.wait-controls .btn')?.disabled)
    await shot(host,'room-'+count);await shot(phone,'guest-'+count)
    assert.equal(await host.locator('.member').count(),count)
    assert.equal(await phone.locator('.member.self b').textContent(),'听松（我）')
    await click(host,'开始游戏');await btn(phone,'自动托管').waitFor();await btn(host,'自动托管').waitFor()
    if(count===4){
      await click(host,'推荐');await click(host,'确认换牌');await click(phone,'推荐');await click(phone,'确认换牌');await host.locator('.missing-button').first().click();await phone.locator('.missing-button').first().click();await host.locator('.hand-tile:enabled').first().waitFor()
      await click(host,'出牌提示');await click(host,'出牌')
    }else{
      assert.equal(await phone.locator('.poker-seat').count(),count)
      if(count===8){await click(phone,'看牌');await phone.locator('.seat-0 .playing-card:not(.covered)').first().waitFor()}
    }
    await shot(host,'playing-'+count);await shot(phone,'phone-'+count)
    await phone.reload();await btn(phone,'自动托管').waitFor();await click(phone,'自动托管');await click(host,'自动托管')
    await host.getByRole('dialog',{name:'本局结算'}).waitFor({timeout:99000});await phone.getByRole('dialog',{name:'本局结算'}).waitFor()
    for(const p of [host,phone]){
      const values=(await p.locator('.score-row>strong').allInnerTexts()).map(Number)
      assert.equal(values.length,count);assert.equal(values.reduce((a,b)=>a+b,0),8888*count)
      await click(p,'返回房间')
    }
    await click(phone,'准备');await click(host,'开始下一局');await btn(phone,'自动托管').waitFor()
    await click(host,'房间');await click(host,'解散房间');await click(host,'确认解散');await host.locator('.lobby').waitFor()
    await phone.getByRole('alert').filter({hasText:'房间已解散'}).waitFor()
    assert.equal(await host.getByRole('button',{name:'我的豆子 10000 豆',exact:true}).count(),1)
    console.log(`✓ ${game} ${count} 人 · 两个独立浏览器、重载续座、自动对战、结算和下一局`)
  }
  assert.deepEqual(responseErrors,[]);assert.deepEqual(errors,[]);assert(nPackets>15)
  console.log('✓ 访客视图隐私检查通过，共 '+nPackets+' 个牌局更新')
}catch(e){await shot(host,'host-error');await shot(phone,'guest-error');console.log(errors);throw e}
finally{stopRoom();await browser.close();app.close()}
