import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'
import {listen} from './mock.mjs'

const url=await listen(app),browser=await chromium.launch({channel:'chrome',headless:true})
const dir='.cache/parallel-room';await mkdir(dir,{recursive:true})
const errors=[]
const pages=await Promise.all([[1280,900],[390,844],[844,390],[360,660]].map(async ([width,height])=>{
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);return p
}))
const [host,a,b,c]=pages
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const marks=async(p,n)=>p.waitForFunction(n=>document.querySelectorAll('.ready-tag').length===n,n)
const all=fn=>Promise.all(pages.map(fn))
const missing=p=>p.locator('.missing-button')
const react=async(p,label)=>{await click(p,'表情');await click(p,label)}
const names=['清风','明月','小竹','山岚']
try{
  await host.goto(url);await click(host,'创建房间');await host.getByLabel('我的昵称').fill(names[0]);await click(host,'开设房间')
  const address=new URL(await host.locator('.lan-invite code').innerText());address.hostname='127.0.0.1'
  for(const [i,p] of pages.entries())if(i){
    if(i===3){
      await host.getByText('空位可用本地 AI 补齐',{exact:true}).waitFor()
      await host.getByText('3/4 位真人',{exact:false}).waitFor()
      await click(host,'开始游戏');await host.getByRole('dialog',{name:'补齐空位'}).waitFor()
    }
    await p.goto(address.href);await p.getByLabel('我的昵称').fill(names[i]);await click(p,'进入房间');await click(p,'准备')
  }
  await host.getByText('全员已准备',{exact:true}).waitFor()
  await host.getByRole('dialog',{name:'补齐空位'}).waitFor({state:'hidden'})
  await click(host,'开始游戏');await all(p=>click(p,'推荐'))
  const choices=await all(p=>p.locator('.raised').evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-label'))))
  assert(choices.every(x=>x.length===3))
  await Promise.all([click(c,'确认换牌'),click(a,'确认换牌')]);await all(p=>marks(p,2))
  await all(async(p,i)=>{
    assert.equal(await p.locator('.hand-tile:enabled').count(),i===0?14:i===2?13:0)
    assert.deepEqual(await p.locator('.raised').evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-label'))),choices[i])
    assert.equal(await p.locator('.incoming').count(),0)
  })
  await Promise.all([react(c,'发火'),react(host,'震惊')]);await all(async(p,i)=>{
    await p.locator(`.pos-${(3-i+4)%4} .art-fire`).waitFor();await p.locator(`.pos-${(4-i)%4} .art-shock`).waitFor()
    assert.equal(await p.locator('.raised').count(),3)
  })
  await host.screenshot({path:dir+'/actors.png'})
  await c.reload();await marks(c,2);assert.equal(await c.locator('.hand-tile:enabled').count(),0)
  await Promise.all([click(b,'确认换牌'),click(host,'确认换牌')]);await all(p=>missing(p).first().waitFor())
  await all(async p=>{assert.equal(await missing(p).count(),3);assert.equal(await p.locator('.incoming').count(),3)})
  await Promise.all([missing(a).nth(1).click(),missing(b).nth(2).click(),missing(c).nth(0).click()])
  await all(p=>marks(p,3))
  await all(async(p,i)=>{
    assert.equal(await p.locator('.profile:not(.pos-0) .missing-tag').count(),0)
    assert.equal(await p.locator('.pos-0 .missing-tag').count(),i?1:0)
    assert.equal(await missing(p).count(),i?0:3)
  })
  await host.screenshot({path:dir+'/private-missing.png'});await missing(host).nth(2).click()
  await all(async(p,i)=>{
    await p.waitForFunction(()=>document.querySelectorAll('.missing-tag').length===4)
    const tags=await p.locator('.missing-tag').allTextContents(),expected=['缺条','缺筒','缺条','缺万']
    assert.deepEqual(tags,[...expected.slice(i),...expected.slice(0,i)])
    assert.equal(await p.locator('.hand-tile:enabled').count(),i?0:14)
  })
  await click(host,'出牌提示');await react(b,'愤怒');await host.locator('.pos-2 .art-angry').waitFor()
  assert.equal(await host.locator('.raised').count(),1);await click(host,'出牌')
  await host.locator('.river-slot').first().waitFor();await host.locator('.reaction-pop').first().waitFor({state:'hidden'})
  await click(host,'房间');await click(host,'解散房间');await click(host,'确认解散');await host.locator('.lobby').waitFor()
  assert.deepEqual(errors,[])
  console.log('✓ 四位真人同时选牌和定缺，乱序确认、重载续座、选择保密、表情定位、出牌权与托管互不影响')
}catch(error){await all((p,i)=>p.screenshot({path:`${dir}/error-${i}.png`}));throw error}
finally{stopRoom();await browser.close();app.close()}
