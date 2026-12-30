import {call,shell,clickBelow as visibleClick,capture,button,click,label,fill,reset} from './avd.mjs'
import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {editions} from '../scripts/editions.mjs'
import {listen} from './mock.mjs'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'
const url=await listen(app)
const browser=await chromium.launch({channel:'chrome',headless:true})
const web=await browser.newPage({viewport:{width:1280,height:880}})
const press=name=>web.getByRole('button',{name,exact:true}).click({timeout:10000})
let reverse='',forward=''
try{
  await reset(editions[0]);await button('创建房间')
  if(!process.env.NO_ANDROID_HOST){
    await click('创建房间')
    await visibleClick('开设房间')
    const target=new URL((await label(/^http:\/\/.*:\d+\/#\d{6}$/)).text);target.hostname='127.0.0.1'
    const port='tcp:'+target.port
    await capture('lan-host');await call('forward',port,port);forward=port
    await web.goto(target.href);await press('进入房间');await press('准备')
    await visibleClick('开始游戏');await click('补齐开局');await button('推荐');await click('推荐');await click('确认换牌')
    await press('推荐');await press('确认换牌');await click(/推荐/);await web.locator('.missing-button').first().waitFor({timeout:9000})
    await capture('lan-android-play');await call('forward','--remove',port);forward=''
    console.log('✓ 安卓开房，浏览器加入，跨端换三张成功')
  }
  if(!process.env.NO_ANDROID_GUEST){
    await reset(editions[0]);await button('加入房间');await web.goto(url);await press('创建房间');await press('德州扑克');await press('2 人桌')
    for(const [name,n] of [['连续局数','2'],['小盲','7'],['大盲','19']])await web.getByLabel(name,{exact:true}).fill(n)
    await press('开设房间')
    const invite=await web.locator('.lan-invite code').innerText({timeout:10000})
    const target=new URL(invite),pin=target.hash.slice(1),actual='tcp:'+target.port
    const direct=process.env.CHUANMA_DIRECT_LAN==='1'
    if(direct)assert(!target.hostname.startsWith('127.'),'直连测试需要房主有局域网地址')
    else{await call('reverse',actual,actual);reverse=actual;target.hostname='127.0.0.1'}
    await click('加入房间');await fill(1,target.host);await fill(2,pin);await visibleClick('进入房间');await visibleClick('准备');await press('开始游戏')
    await button('自动托管');await capture('lan-guest');await press('弃牌');await press('暂停倒计时')
    await label('房主已暂停连打');await capture('lan-between');await press('继续倒计时')
    await web.locator('.poker-top').filter({hasText:'第 2/2 局'}).waitFor({timeout:20000});await click('弃牌')
    await web.getByRole('dialog',{name:'本局结算'}).waitFor({timeout:25000});await label('本场已结束');await capture('lan-settled')
    assert.deepEqual(await web.locator('.series-ranks>div>span:last-child').allTextContents(),['0','0'])
    console.log(`✓ 安卓${direct?'通过局域网地址直连':'加入'}电脑房间，7/19 盲注、自动连打、末局亮牌与累计结算通过`)
  }
}catch(e){await capture('lan-error');await web.screenshot({path:'.cache/lan-web/android-host-error.png'});throw e}
finally{if(reverse)await call('reverse','--remove',reverse);if(forward)await call('forward','--remove',forward);await shell('am','force-stop',editions[0].androidId);stopRoom();await browser.close();app.close()}
