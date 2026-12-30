import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {listen} from './mock.mjs'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'

const url=await listen(app),browser=await chromium.launch({channel:'chrome',headless:true})
const dir='.cache/series';await mkdir(dir,{recursive:true})
const errors=[]
const pages=await Promise.all([[1310,970],[390,844]].map(async ([width,height])=>{
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(18500);return p
}))
const [host,phone]=pages,all=fn=>Promise.all(pages.map(fn))
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const click=(p,name)=>btn(p,name).click()
const edit=(p,name,n)=>p.getByLabel(name,{exact:true}).fill(String(n))
const shot=(p,id)=>p.screenshot({path:`${dir}/${id}.png`})
const expectRound=async n=>all(async p=>{
  await p.locator('.poker-top').filter({hasText:`第 ${n}/3 局`}).waitFor()
  assert((await p.locator('.poker-top').innerText()).includes('7/19'))
  assert.equal(await p.getByRole('dialog').count(),0)
  assert.equal(await p.locator('.other .covered').count(),2)
})
const settle=async n=>{
  await click(pages[(n-1)%2],'弃牌')
  await all(async p=>{
    await p.getByRole('dialog',{name:'本局结算'}).waitFor()
    await p.getByText(`本场第 ${n} / 3 局`,{exact:true}).waitFor()
    assert.equal(await p.locator('.score-row .playing-card:not(.covered)').count(),4)
    assert.equal(await btn(p,'返回房间').count(),Number(n===3))
    assert.equal(await btn(p,'立即下一局').count(),Number(p===host&&n!==3))
  })
}
try{
  await phone.goto(pathToFileURL('dist/full/index.html').href);await click(phone,'游戏设置')
  await edit(phone,'底豆',37);await edit(phone,'封顶番数',31);assert(await btn(phone,'保存设置').isDisabled())
  await edit(phone,'封顶番数',8);await click(phone,'保存设置');await phone.reload();await click(phone,'麻将玩法表')
  assert.equal(await phone.getByLabel('底豆',{exact:true}).inputValue(),'37')
  assert.equal(await phone.getByLabel('封顶番数',{exact:true}).inputValue(),'8')
  await edit(phone,'底豆',17);await edit(phone,'封顶番数',9);await shot(phone,'mahjong-custom')
  await click(phone.getByRole('dialog'),'开始对局');assert.match(await phone.locator('.round-info').innerText(),/17.*9/s)
  await phone.goto(url);await click(phone,'炸金花');await edit(phone,'底豆',5001);assert(await btn(phone,'开始对局').isDisabled())
  await edit(phone,'底豆',27);await shot(phone,'three-custom');await click(phone,'开始对局');await phone.locator('.table-base').filter({hasText:'底豆 27'}).waitFor()
  await click(phone,'大厅');await click(phone,'德州扑克');await click(phone,'2 人桌');await edit(phone,'小盲',7);await edit(phone,'大盲',7)
  assert(await btn(phone,'开始对局').isDisabled());await edit(phone,'大盲',19);await shot(phone,'texas-custom')
  await click(phone,'开始对局');await click(phone,'确认换桌');await phone.locator('.table-base').filter({hasText:'7/19'}).waitFor()
  await click(phone,'自动托管');await btn(phone,'下一局').waitFor();await click(phone,'下一局');await phone.locator('.table-base').filter({hasText:'7/19'}).waitFor()
  await click(phone,'大厅');await click(phone,'创建房间');await edit(phone,'底豆',17);await edit(phone,'封顶番数',9);await edit(phone,'连续局数',12)
  await phone.locator('.lan-submit').scrollIntoViewIfNeeded();await shot(phone,'create-phone')
  console.log('✓ 三种玩法手填底豆、封顶、独立大小盲、输入校验、保存并恢复、下一局沿用')
  await host.goto(url);await click(host,'创建房间');assert.equal(await host.getByLabel('连续局数').inputValue(),'4')
  await edit(host,'连续局数',1000);assert(await btn(host,'开设房间').isDisabled());await edit(host,'连续局数',3)
  await edit(host,'底豆',37);await edit(host,'封顶番数',10);await click(host,'调整规则');await click(host,'完成')
  await host.getByLabel('我的昵称').fill('飞雪');await shot(host,'create-mahjong')
  await click(host,'德州扑克');await click(host,'2 人桌');await edit(host,'初始金币',300)
  await edit(host,'小盲',7);await edit(host,'大盲',301);assert(await btn(host,'开设房间').isDisabled())
  await edit(host,'大盲',19);await host.locator('.lan-title h2').click();await shot(host,'create-texas');await click(host,'开设房间')
  const invite=new URL(await host.locator('.lan-invite code').innerText());invite.hostname='127.0.0.1'
  await phone.goto(invite.href);await phone.getByLabel('我的昵称').fill('竹影');await click(phone,'进入房间')
  await all(async p=>{const summary=await p.locator('.room-summary').innerText();assert.match(summary,/每场 3 局/);assert.match(summary,/盲注 7\/19/)})
  await click(phone,'准备');await click(host,'开始游戏');await expectRound(1)
  await host.locator('.poker-buttons').filter({hasText:'跟注 12 豆'}).waitFor();await click(host,'加注');assert.equal(await host.getByLabel('本轮总投入').inputValue(),'38');await click(host,'取消')
  await settle(1);await click(host,'暂停倒计时');await phone.getByText('房主已暂停连打').waitFor();await phone.reload()
  await phone.getByText('房主已暂停连打').waitFor();await click(host,'继续倒计时');await phone.getByText(/秒后自动开局/).waitFor()
  await shot(host,'break');await shot(phone,'break-phone');await click(phone,'查看牌桌');await click(phone,'房间')
  assert.equal(await btn(phone,'准备').count(),0);await expectRound(2)
  await settle(2);await click(host,'立即下一局');await expectRound(3);await settle(3)
  await all(async p=>{
    await p.getByText('本场已结束').waitFor();assert.deepEqual(await p.locator('.series-ranks>div').allTextContents().then(v=>v.map(s=>s.replace('（我）',''))),['竹影+7','飞雪-7'])
    assert.equal(await p.locator('.series-buttons').count(),0)
  })
  await shot(host,'final');await shot(phone,'final-phone');await all(p=>click(p,'返回房间'));await click(phone,'准备');await click(host,'开始下一场')
  await expectRound(1);await click(host,'记分牌');await host.locator('summary').click();assert.deepEqual(await host.locator('.series-ranks>div>span:last-child').allTextContents(),['0','0'])
  await click(host,'继续对局');await click(host,'解散确认');await click(host,'确认解散');await host.locator('.lobby').waitFor()
  assert.deepEqual(errors,[]);console.log('✓ 两个真人客户端三局连打，独立盲注、暂停、重载、自动发牌、提前开局、末局累计盈亏与下一场归零')
}catch(e){await all((p,i)=>shot(p,'error-'+i));throw e}
finally{stopRoom();app.close();await browser.close()}
