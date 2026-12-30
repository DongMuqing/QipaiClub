import {shell,reset,capture,click,label,back,button,tap,find,readTree} from './avd.mjs'
import {editions} from '../scripts/editions.mjs'
import assert from 'node:assert/strict'

// WebView exposes role=option as list items, with the detail either in the
// same node as the label or a separate child depending on the Android version.
const option=async pattern=>tap(await find(String(pattern),rows=>rows.find(v=>v.visible&&pattern.test(v.text))))
try{
  await shell('cmd','window','user-rotation','lock','0')
  await reset(editions[0]);await click('创建房间');await click('德州扑克')
  await click('真人席位');await button('关闭选项');await label(/真人席位包含房主/);await capture('picker-seats')
  await back();await button('真人席位');await click('真人席位');await button('关闭选项')
  await option(/^3 人(?:$|\s)/);await label(/共 6 人.*3 位本地 AI/);await capture('picker-selected')
  await click('摇骰子');await click('房间人数上限');await button('关闭选项');await capture('picker-count')
  await option(/^9 人$/);await button('房间人数上限');await back();await button('AI 供应商')
  console.log('✓ 安卓房间内的新选择弹窗、返回取消、真人席位与骰盅房人数选择')
  await click('AI 供应商');await button('自定义供应商')
  assert(!(await readTree()).some(r=>r.text.includes('中转')))
  await capture('picker-providers');await click('自定义供应商');await click('接口协议');await button('关闭选项');await capture('picker-protocol')
  await back();await button('保存');await click('模型厂商');await button('关闭选项');await capture('picker-brand')
  await option(/^DeepSeek$/);await label('DeepSeek');await button('保存');await back()
  console.log('✓ 安卓供应商分类、协议与厂商弹窗、嵌套返回、选中并保留编辑页')
}catch(e){await capture('picker-error');throw e}
finally{await shell('cmd','window','user-rotation','free');await shell('am','force-stop',editions[0].androidId)}
