import {pick} from './pick.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {listen} from './mock.mjs'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'

const url=await listen(app),browser=await chromium.launch({channel:'chrome',headless:true})
const dir='.cache/lan-dice';await mkdir(dir,{recursive:true})
const errors=[]
const names=['飞雪','青竹','秋水','阿梅','阿森','西瓜','风和','点点','晓晴']
const pages=await Promise.all([[1330,900],[390,844],[844,390],[320,568],[360,640],[1024,728],[768,1024],[1280,720],[412,914]].map(async ([width,height])=>{
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(17000);return p
}))
const [host,phone,wide,small]=pages
const all=fn=>Promise.all(pages.map(fn))
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const click=(p,name)=>btn(p,name).click()
const shot=(p,id)=>p.screenshot({path:`${dir}/${id}.png`})
const counts=async p=>(await p.locator('.dice-stats strong').allTextContents()).map(Number)
const sum=c=>c.reduce((s,n)=>s+n,0),points=c=>c.reduce((s,n,i)=>s+n*(i+1),0)
const table=p=>p.locator('.cup-breakdown tbody tr').evaluateAll(nodes=>nodes.map(n=>({name:n.querySelector('b').textContent,nums:[...n.querySelectorAll('td')].map(x=>Number(x.textContent)),auto:!!n.querySelector('small')})))
const checkBounds=async p=>{
  const clipped=await p.evaluate(()=>[...document.querySelectorAll('header,.cup-panel,.cup-play,.cup-breakdown,.dice-stats,.cup-private,.cup-actions,.cup-roster')].filter(e=>e.scrollWidth-e.clientWidth>2||e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1).map(e=>[innerWidth,e.className,e.clientWidth,e.scrollWidth]))
  assert.deepEqual(clipped,[])
}
const covered=async p=>{
  assert.equal(await p.locator('.cup-play .dice-scene,.dice-summary,.cup-breakdown').count(),0)
  assert.deepEqual(await p.locator('.dice-stats strong').allTextContents(),Array(6).fill('–'))
  assert.equal(await p.locator('.dice-stats [aria-label$="待揭晓"]').count(),6)
}
try{
  await host.goto(url);await click(host,'创建房间');await click(host,'摇骰子')
  assert.equal(await host.getByLabel('初始金币').count(),0)
  assert.equal(await host.getByLabel('每人骰子').inputValue(),'5')
  await pick(host.getByLabel('房间人数上限'),'9')
  for(const n of ['0','1.5','100']){await host.getByLabel('每人骰子').fill(n);assert(await btn(host,'开设房间').isDisabled())}
  await click(host,'99 颗');await host.getByLabel('连续局数').fill('3')
  await host.getByLabel('我的昵称').fill(names[0]);await host.locator('.lan-title h2').click();await shot(host,'create')
  await click(host,'开设房间')
  const invite=new URL(await host.locator('.lan-invite code').innerText());invite.hostname='127.0.0.1'
  await Promise.all(pages.slice(1).map(async(p,i)=>{await p.goto(invite.href);await p.getByLabel('我的昵称').fill(names[i+1]);await click(p,'进入房间');await click(p,'准备')}))
  await host.getByText('9 人已准备').waitFor();await click(host,'开始游戏')
  await all(async p=>{await btn(p,'全桌开盅').waitFor();await covered(p);await checkBounds(p)})
  await shot(phone,'ready');await shot(small,'small');await shot(wide,'landscape')
  await all(p=>click(p,'摇一摇'));await all(async p=>{await btn(p,'看我的').waitFor();await covered(p);await click(p,'看我的')})
  await host.getByText('已摇 9 / 9').waitFor();await shot(host,'private');await shot(phone,'phone-private');await shot(wide,'wide-private')
  const privateCounts=await all(counts)
  for(const c of privateCounts)assert.equal(sum(c),99)
  await phone.reload();await btn(phone,'看我的').waitFor();await covered(phone);await click(phone,'看我的');assert.deepEqual(await counts(phone),privateCounts[1]);await click(phone,'盖上');await covered(phone)
  await click(phone,'表情');await click(phone,'鲜花');await host.locator('.cup-player .art-flowers').waitFor()
  await click(wide,'房间');await btn(wide,'返回牌桌').waitFor()
  await click(phone,'全桌开盅');await all(p=>p.locator('.cup-breakdown').waitFor())
  const gold=await table(host)
  for(const [i,name] of names.entries())assert.deepEqual(gold.find(x=>x.name===name),{name,nums:[...privateCounts[i],points(privateCounts[i])],auto:false})
  const totals=privateCounts[0].map((_,i)=>sum(privateCounts.map(c=>c[i])))
  assert.equal(sum(totals),891)
  await all(async p=>{
    assert.deepEqual(await table(p),gold);assert.deepEqual(await counts(p),totals)
    assert.equal(await p.locator('.cup-banner>span').innerText(),'青竹 开盅')
    assert.equal(await p.locator('.cup-banner>b').innerText(),`9 人 · 891 颗 · 共 ${points(totals)} 点`)
    await checkBounds(p)
  })
  await shot(host,'total');await shot(phone,'phone-total');await shot(wide,'wide-total');await shot(small,'small-total')
  console.log('✓ 九个独立客户端各摇 99 颗，私看、盖回、刷新重连、表情、客席开盅，全桌 891 颗逐点核对一致')
  await click(host,'开始下一局');await all(p=>btn(p,'摇一摇').waitFor())
  await click(phone,'摇一摇');await click(phone,'看我的');const partial=await counts(phone)
  await Promise.all([click(host,'全桌开盅'),click(small,'全桌开盅')]);await all(p=>p.locator('.cup-breakdown').waitFor())
  const first=await table(host);assert.equal(first.filter(x=>x.auto).length,8);assert.deepEqual(first.find(x=>!x.auto).nums,[...partial,points(partial)])
  await all(async p=>{assert.deepEqual(await table(p),first);assert.equal(sum(await counts(p)),891)})
  await shot(host,'early');await click(host,'开始下一局');await all(p=>btn(p,'摇一摇').waitFor())
  await click(wide,'全桌开盅');await all(p=>btn(p,'返回房间').waitFor())
  await all(async p=>{assert((await table(p)).every(x=>x.auto));await click(p,'返回房间')})
  await Promise.all(pages.slice(1).map(p=>click(p,'准备')));await click(host,'开始下一场');await all(p=>p.getByText('第 1 / 3 局').waitFor())
  await click(host,'解散确认');await click(host,'确认解散');await host.locator('.lobby').waitFor()
  await Promise.all(pages.slice(1).map(p=>p.getByRole('alert').filter({hasText:'房间已解散'}).waitFor()))
  assert.deepEqual(errors,[]);console.log('✓ 早开自动补摇、多人同时开盅、未摇直接开盅、三局连玩、重开下一场及全员解散')
}catch(e){console.error(errors);await all((p,i)=>shot(p,'error-'+i));throw e}
finally{stopRoom();app.close();await browser.close()}
