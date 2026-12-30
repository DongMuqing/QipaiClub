import {pick} from './pick.mjs'
import {call,shell,wait,tap,back,capture,click,button,label,reset} from './avd.mjs'
import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {editions} from '../scripts/editions.mjs'
import {listen} from './mock.mjs'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'

// Run only with the dedicated AVD and the static QR from camera-fixture.mjs.
const url=await listen(app),browser=await chromium.launch({channel:'chrome',headless:true})
const host=await browser.newPage({viewport:{width:1300,height:880}})
host.setDefaultTimeout(18000)
const press=name=>host.getByRole('button',{name,exact:true}).click()
const port='tcp:18337'
let mapped=false
const systemTap=async (pkg,match)=>{
  // Wait for Android's minimum permission-dialog display time before tapping.
  if(pkg==='permissioncontroller')await wait(1700)
  for(let i=0;i<7;i++){
    const xml=await call('exec-out','uiautomator','dump','/dev/tty')
    for(const [node] of xml.matchAll(/<node [^>]+>/g)){
      if(!node.includes(pkg)||!node.includes(match))continue
      const [l,t,r,b]=node.match(/bounds="([^"]+)"/)[1].match(/-?\d+/g).map(Number)
      if(r>l&&b>t){await tap({x:(l+r)>>1,y:(t+b)>>1,visible:true});return}
    }
    await wait(600)
  }
  throw new Error('系统未显示 '+match)
}
try{
  await host.addInitScript(()=>{
    const random=crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues=x=>{if(x instanceof Uint32Array&&x.length===1){x[0]=321908;return x}return random(x)}
  })
  await host.goto(url);await press('创建房间');await press('开设房间')
  const invite=new URL(await host.locator('.lan-invite code').innerText());assert.equal(invite.port,'18337');assert.equal(invite.hash,'#421908')
  await call('reverse',port,port);mapped=true
  const element=host.locator('.lan-invite .choice-trigger')
  if(await element.count())await pick(element,'127.0.0.1:18337')
  const shot='.cache/android/results/qr-host.png'
  await host.screenshot({path:shot})
  const friend=host.locator('.member').nth(1)
  if(!process.env.SKIP_LIVE_SCAN){
    await reset(editions[0]);await click('加入房间');await button('扫码入房');await wait(1800);await capture('qr-entry')
    await click('扫码入房');await systemTap('permissioncontroller','permission_allow_foreground_only_button')
    await wait(1400);await capture('qr-camera')
    await button('准备');await capture('qr-joined');await click('准备');await friend.getByText('已准备',{exact:true}).waitFor()
    await wait(800)
    const camera=await shell('dumpsys','media.camera')
    assert(!camera.match(/Active Camera Clients:[^\n]*cn\.chuanma/))
    await click('退出房间');await click('确认退出');await friend.getByText('等待加入',{exact:true}).waitFor()
    console.log('✓ 安卓相机授权、实况扫码、自动入座、准备和退房')
  }
  if(!process.env.SKIP_PHOTO_SCAN){
    await reset(editions[0]);await click('加入房间');await click('扫码入房')
    await systemTap('permissioncontroller','permission_deny_button')
    await label(/相机权限未开启/);await capture('qr-denied');await back();await button('识别截图')
    const photo='/sdcard/Download/qr-invite-31.png'
    await call('push',shot,photo)
    await shell('am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file://'+photo)
    await click('识别截图');await wait(650);await systemTap('documentsui','qr-invite-31')
    await button('准备');await click('准备');await friend.getByText('已准备',{exact:true}).waitFor()
    console.log('✓ 拒绝相机权限后，从文件选择器识别整张房间截图，自动入座')
    await press('开始游戏');await press('补齐开局');await click('横屏');await button('竖屏');await capture('qr-lan-landscape')
    await click('推荐');await click('确认换牌');await label(/已确认换牌/);await press('推荐');await press('确认换牌')
    await click(/缺.\s*推荐/);await label(/已定缺/);await host.locator('.missing-button').first().click()
    await host.locator('.hand-tile:enabled').first().waitFor()
    await click('表情');await click('鲜花');await host.locator('.pos-1 .art-flowers').waitFor()
    await press('解散确认');await press('确认解散');await label('房间已解散')
    console.log('✓ 联机横屏，安卓客席先于房主确认换牌、定缺，发鲜花并在房主端看到')
  }
}catch(e){await capture('qr-error');throw e}
finally{
  if(mapped)await call('reverse','--remove',port)
  for(const {androidId} of editions)await shell('am','force-stop',androidId)
  stopRoom();await browser.close();app.close()
}
