import {shell,wait,capture,click,button,label,reset,back,find} from './avd.mjs'
import {editions} from '../scripts/editions.mjs'
import {strict as assert} from 'node:assert'

const size=async name=>{
  await wait(650);await capture(name)
  const {readFile}=await import('node:fs/promises')
  const png=await readFile('.cache/android/results/'+name+'.png')
  return {w:png.readUInt32BE(16),h:png.readUInt32BE(20)}
}
try{
  await shell('cmd','window','user-rotation','lock','0')
  for(const ed of editions){
    await reset(ed)
    if(ed.full)await click('四川麻将')
    await click('开始对局');await button('横屏');await click('推荐');await label(/3\/3/)
    await click('横屏');await button('竖屏');await label(/3\/3/)
    const wide=await size('landscape-'+ed.key);assert(wide.w>wide.h)
    await click('表情')
    await find('八个表情',rows=>rows.filter(x=>x.visible&&['震惊','愤怒','发火','鲜花','大笑','得意','流泪','比心'].includes(x.text)).length===8)
    await capture('emotes-'+ed.key);await click(ed.full?'发火':'震惊');await wait(890);await capture('reaction-'+ed.key)
    await button('确认换牌');await click('确认换牌');await button(/缺.\s*推荐/);await capture('missing-wide-'+ed.key)
    await click('竖屏');await button('横屏');const portrait=await size('portrait-'+ed.key);assert(portrait.h>portrait.w)
    await click(/缺.\s*推荐/);await click('横屏');await button('竖屏');await click('出牌提示');await button('出牌');await capture('play-wide-'+ed.key)
    await click('出牌');await click('记分牌');await label('豆子余额');await back();await click('大厅')
    await label('加入房间');await wait(1750);const lobby=await size('lobby-after-'+ed.key);assert(lobby.h>lobby.w)
    assert.match(await shell('dumpsys','window','displays'),/mCurrentAppOrientation=SCREEN_ORIENTATION_UNSPECIFIED/)
    console.log('✓ '+ed.name+' 锁定竖屏时切换横屏、保留选牌、发送表情、换牌、切回竖屏定缺、横屏出牌、离桌恢复系统方向')
  }
}catch(e){await capture('orientation-error');throw e}
finally{await shell('cmd','window','user-rotation','free')}
