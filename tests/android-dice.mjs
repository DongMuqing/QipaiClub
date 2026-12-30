import assert from 'node:assert/strict'
import {call,shell,wait,capture,click,button,reset,back,find,label} from './avd.mjs'
import {editions} from '../scripts/editions.mjs'

const [club]=editions
const accel=async value=>{const reply=await call('emu','sensor','set','acceleration',value);assert.match(reply,/OK/)}
const rest='0:9.78:0.81'
async function shake(){
  for(const value of ['18:10:6',rest,'-18:10:-6',rest,'18:10:6',rest]){await accel(value);await wait(105)}
}
try{
  await shell('cmd','window','user-rotation','lock','0')
  await accel(rest);await reset(club);await button('聚会骰盅');await wait(500);await capture('dice-hall')
  await click('聚会骰盅');await button('摇一摇');await button('振动反馈');await wait(1000);await capture('dice-ready')
  await click('增加骰子');await label('6 颗');await shake();await wait(1350)
  await label(/6 颗.*共 \d+ 点/);await button('再摇一次');await capture('dice-shake')
  console.log('✓ 加速度传感器触发摇骰，六颗骰子显示结果与点数')
  const stats=await shell('dumpsys','vibrator_manager')
  console.log('振动服务中存在当前应用调用记录',stats.includes(club.androidId))
  await click('振动反馈');await click('摇动手机');await click('盖盅摇骰');await click('5 颗');await click('摇一摇');await wait(1250)
  await label(/点骰盅开盅/);await capture('dice-covered');await click('开盅');await label(/5 颗.*共 \d+ 点/);await capture('dice-reveal')
  await shell('input','keyevent','HOME');await wait(900)
  await shell('am','start','-W','-n',`${club.androidId}/cn.chuanma.game.MainActivity`);await wait(750)
  await label(/点骰盅开盅/);await click('开盅');await label(/5 颗.*共 \d+ 点/)
  console.log('✓ 从系统桌面恢复时已重新盖盅')
  await shake();await wait(1200);await button('盖上')
  await click('盖上');await click('公开摇骰');await click('20 颗');await click('摇一摇');await wait(1350);await label(/20 颗.*共 \d+ 点/)
  await shell('cmd','window','user-rotation','lock','1');await wait(1500);await button('再摇一次');await capture('dice-wide')
  await click('摇动手机');await back();await button('聚会骰盅')
  await shake();await wait(1400);await button('聚会骰盅')
  await click('聚会骰盅');await find('恢复数量',rows=>rows.some(r=>r.type==='EditText'&&r.text==='20'));await button('摇一摇');await back()
  console.log('✓ 盖盅、开盅、点数隐藏、关闭摇动、横屏 20 颗、离场停用与重新打开')
}catch(e){await capture('dice-error');throw e}
finally{await accel(rest);await shell('cmd','window','user-rotation','free');await shell('am','force-stop',club.androidId)}
