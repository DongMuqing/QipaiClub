import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {call,shell,wait,clickBelow,capture,button,click,label,fill,reset} from './avd.mjs'
import {rest,shake} from './shake.mjs'
import {editions} from '../scripts/editions.mjs'
import {listen} from './mock.mjs'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'

const url=await listen(app),browser=await chromium.launch({channel:'chrome',headless:true})
const web=await browser.newPage({viewport:{width:1280,height:880}})
web.setDefaultTimeout(18000)
const press=name=>web.getByRole('button',{name,exact:true}).click()
const check=async(n,unrolled)=>{
  const summary=await web.locator('.cup-banner>b').innerText()
  assert(summary.startsWith(`2 人 · ${n} 颗 · 共 `),summary)
  const stats=(await web.locator('.cup-banner strong').allTextContents()).map(Number)
  assert.equal(stats.reduce((a,b)=>a+b),n)
  assert.equal(await web.locator('.cup-breakdown small').count(),unrolled)
  await label(summary)
}
let reverse='',forward=''
try{
  await shell('cmd','window','user-rotation','lock','0');await rest()
  if(!process.env.NO_ANDROID_HOST){
    await reset(editions[0]);await click('创建房间');await click('摇骰子');await click('99 颗')
    await capture('cup-create');await clickBelow('开设房间')
    const invite=new URL((await label(/^http:\/\/.*:\d+\/#\d{6}$/)).text);invite.hostname='127.0.0.1'
    const port='tcp:'+invite.port
    await call('forward',port,port);forward=port
    await web.goto(invite.href);await press('进入房间');await press('准备')
    await clickBelow('开始游戏');await button('摇一摇');await capture('cup-host')
    await shake(1450);await wait(850);await button('摇一摇')
    await shake();await button('看我的');await click('看我的');await label('各点数已汇总');await capture('cup-host-private')
    await press('摇一摇');await press('看我的');await press('全桌开盅');await check(198,0);await capture('cup-host-total')
    await click('开始下一局');await button('摇一摇');await click('全桌开盅');await check(198,2)
    await click('解散确认');await click('确认解散');await web.getByText('房间已解散').waitFor()
    await call('forward','--remove',port);forward=''
    console.log('✓ 安卓开房每人 99 颗，短摇未触发、持续摇动触发、网页端开盅、两端核对汇总与下一局提前开盅')
  }
  if(!process.env.NO_ANDROID_GUEST){
    await reset(editions[0]);await click('加入房间');await web.goto(url);await press('创建房间');await press('摇骰子');await press('开设房间')
    const invite=new URL(await web.locator('.lan-invite code').innerText()),port='tcp:'+invite.port
    await call('reverse',port,port);reverse=port;invite.hostname='127.0.0.1'
    await fill(1,invite.host);await fill(2,invite.hash.slice(1));await clickBelow('进入房间');await clickBelow('准备');await press('开始游戏')
    await button('摇一摇');await click('摇一摇');await click('看我的');await label(/5 颗.*共 \d+ 点/);await capture('cup-guest-private')
    await shell('input','keyevent','HOME');await wait(650);await shell('am','start','-W','-n',`${editions[0].androidId}/cn.chuanma.game.MainActivity`)
    await button('看我的');await click('全桌开盅');await check(10,1);await capture('cup-guest-total')
    await press('开始下一局');await button('摇一摇');await press('解散确认');await press('确认解散');await label('房间已解散')
    console.log('✓ 安卓客席单击摇骰、退后台自动盖盅、客席提前开盅、电脑端自动补摇、继续与解散')
  }
}catch(e){await capture('cup-error');await web.screenshot({path:'.cache/android/results/cup-web-error.png'});throw e}
finally{
  if(reverse)await call('reverse','--remove',reverse)
  if(forward)await call('forward','--remove',forward)
  await rest();await shell('cmd','window','user-rotation','free');await shell('am','force-stop',editions[0].androidId)
  stopRoom();await browser.close();app.close()
}
