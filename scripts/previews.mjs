import {pick} from '../tests/pick.mjs'
import {chromium} from 'playwright-core'
import {mkdir,copyFile} from 'node:fs/promises'
import {once} from 'node:events'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {editions,releaseDir} from './editions.mjs'
import {app} from './server.mjs'

const folder=join(releaseDir,'预览')
await mkdir(folder,{recursive:true})
app.listen(0,'127.0.0.1');await once(app,'listening')
const browser=await chromium.launch({channel:'chrome',headless:true})
const desktop={width:1440,height:960},phone={width:390,height:844}
const open=async (url,seed=571004)=>{
  const p=await browser.newPage({viewport:desktop,reducedMotion:'reduce'})
  p.setDefaultTimeout(15000)
  await p.addInitScript(n=>{
    let seed=n
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    localStorage.setItem('cm.v1.preferences',JSON.stringify({speed:80,sound:false,name:'竹音'}))
  },seed)
  await p.goto(url);await p.locator('.lobby').waitFor();return p
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const shot=async(p,name)=>{await p.waitForTimeout(240);await p.screenshot({path:join(folder,name+'.png')});console.log('✓ '+name)}
const [full]=editions.map(x=>pathToFileURL(x.html).href)
try{
  const main=await open(full)
  await shot(main,'01-棋牌小馆大厅')
  await click(main,'更换外观');await shot(main,'02-头像与外观');await click(main,'取消')
  await main.setViewportSize(phone);await shot(main,'03-手机大厅');await main.close()
  const mahjong=await open(full);await click(mahjong,'四川麻将')
  await shot(mahjong,'04-麻将玩法表');await click(mahjong,'开始对局');await click(mahjong,'推荐')
  await mahjong.locator('.toast').waitFor({state:'hidden'});await shot(mahjong,'05-换三张');await click(mahjong,'确认换牌')
  await mahjong.locator('.missing-button').first().waitFor();await shot(mahjong,'06-定缺');await mahjong.close()
  const rooms=await open(`http://127.0.0.1:${app.address().port}/`)
  await click(rooms,'创建房间');await click(rooms,'德州扑克');await click(rooms,'9 人桌')
  await pick(rooms.getByLabel('真人席位'),'6');await rooms.getByLabel('初始金币').fill('20000')
  await rooms.getByLabel('小盲',{exact:true}).fill('7');await rooms.getByLabel('大盲',{exact:true}).fill('19');await rooms.getByLabel('连续局数').fill('12')
  await rooms.locator('.lan-title h2').click();await shot(rooms,'07-创建局域网房间');await rooms.close()
  const trio=await open(full,9893)
  await click(trio,'炸金花');await click(trio,'8 人桌');await click(trio,'开始对局');await click(trio,'看牌')
  await shot(trio,'08-八人炸金花');await trio.close()
  const texas=await open(full,9172)
  await click(texas,'德州扑克');await click(texas,'9 人桌');await click(texas,'开始对局')
  for(let i=0;i<5;i++){
    await texas.locator('.poker-buttons .btn').first().waitFor()
    if(await texas.locator('.community .playing-card').count()>=3||await texas.locator('dialog').count())break
    const wager=texas.locator('.poker-buttons .btn').filter({hasText:/跟注|过牌/})
    if(!await wager.count())break
    await wager.click()
  }
  await shot(texas,'09-九人德州');await texas.setViewportSize(phone);await shot(texas,'10-手机九人桌')
  await texas.setViewportSize({width:438,height:1050});await click(texas,'记分牌');await shot(texas,'11-手机记分牌')
}finally{await browser.close();app.close()}
// Use actual emulator and independent-client screenshots when available.
for(const [source,name] of [
  ['android/results/landscape-full','12-安卓横屏'],['android/results/qr-entry','13-扫码入房'],
  ['android/results/emotes-full','14-对局表情'],['lan-full/settled-8','15-炸金花结算'],['lan-full/settled-9','16-德州结算'],
  ['series/create-mahjong','17-自定义麻将房间'],['series/break','18-连打倒计时'],['series/final-phone','19-本场总分'],
  ['android/results/reaction-full','20-横屏亮表情'],['series/texas-custom','21-自定义盲注'],
  ['providers/catalog','22-模型厂商'],['providers/contest','23-不同厂商同桌'],['android/results/dice-hall','24-Android大厅'],
  ['android/results/dice-shake','25-公开摇骰'],['android/results/dice-covered','26-盖盅摇骰'],['android/results/dice-wide','27-横屏骰盅'],
  ['android/results/dice-99','28-九十九颗骰子'],['lan-dice/create','29-创建骰盅房间'],['lan-dice/ready','30-各自摇骰'],['lan-dice/phone-total','31-全桌汇总'],
  ['android/results/picker-seats','32-真人席位'],['android/results/picker-count','33-骰盅人数'],['android/results/picker-brand','34-模型厂商选择']
]){
  try{await copyFile('.cache/'+source+'.png',join(folder,name+'.png'));console.log('✓ '+name)}catch(e){if(e.code!=='ENOENT')throw e}
}
