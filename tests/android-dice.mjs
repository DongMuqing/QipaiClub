import {shell,wait,capture,click,button,reset,back,find,label} from './avd.mjs'
import {rest,shake} from './shake.mjs'
import {editions} from '../scripts/editions.mjs'

const [club]=editions
try{
  await shell('cmd','window','user-rotation','lock','0')
  await rest();await reset(club);await button('聚会骰盅');await wait(500);await capture('dice-hall')
  await click('聚会骰盅');await button('摇一摇');await button('振动反馈');await wait(1000);await capture('dice-ready')
  await click('增加骰子');await label('6 颗');await shake(1600);await wait(820);await button('摇一摇')
  await shake(1100);await wait(760);await button('摇一摇')
  console.log('✓ 两段不足两秒的摇动不会触发或合并')
  await shake(5250);await wait(1350);await label(/第 1 次/)
  await label(/6 颗.*共 \d+ 点/);await button('再摇一次');await capture('dice-shake')
  console.log('✓ 持续摇动五秒只触发一次，六颗骰子显示结果与点数')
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
  await shell('cmd','window','user-rotation','lock','0');await wait(1200);await click('99 颗');await click('摇一摇');await wait(1300)
  await label('各点数已汇总');await capture('dice-99')
  await click('摇动手机');await back();await button('聚会骰盅')
  await shake();await wait(1400);await button('聚会骰盅')
  await click('聚会骰盅');await find('恢复数量',rows=>rows.some(r=>r.type==='EditText'&&r.text==='99'));await button('摇一摇');await back()
  console.log('✓ 盖盅、开盅、点数隐藏、关闭摇动、横屏 20 颗、99 颗汇总、离场停用与重新打开')
}catch(e){await capture('dice-error');throw e}
finally{await rest();await shell('cmd','window','user-rotation','free');await shell('am','force-stop',club.androidId)}
