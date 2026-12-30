import {call,shell,wait,find,tap,back,capture,button,click,label,fill,start,reset} from './avd.mjs'
import {strict as assert} from 'node:assert'
import {editions} from '../scripts/editions.mjs'
import {listen,mockApi,testToken} from './mock.mjs'
async function providerTest(edition,url,mock){
  const id=edition.androidId
  await click('AI 供应商');await click('自定义供应商')
  await fill(0,'LocalRelay');await fill(1,url+'/v1');await fill(2,'grok-4.7');await fill(3,testToken)
  await tap(await label(/用 Android 加密/))
  await click('获取模型');await label(/可用模型/)
  await click('测试连接');await label(/已连接，模型/)
  await capture('model-check')
  await click('保存');await label(/LocalRelay/);await back()
  await shell('am','force-stop',id);await start(id)
  await click('AI 供应商');await click(/LocalRelay/)
  await click('测试连接');await label(/已连接，模型/)
  assert.deepEqual(mock.calls.map(c=>c.mode),['list','openai','openai'])
  for(const c of mock.calls.slice(1)){assert.equal(c.model,'grok-4.7');assert.deepEqual(c.range,[0,1,2])}
  await shell('input','swipe','738','1440','738','680','330');await wait(450)
  await click('删除供应商');await click('确认删除');await button('自定义供应商');await back()
  console.log('✓ 安卓模型列表、连接、加密存储、应用重启、再次调用、移除')
}
const [full]=editions
const mock=mockApi()
const url=await listen(mock.api),port='tcp:'+new URL(url).port
try{
  await call('reverse',port,port)
  if(!process.env.SKIP_ANDROID_RELAY){
    await reset(full);await providerTest(full,url,mock)
  }
  if(!process.env.SKIP_ANDROID_GAMES){
    if(!process.env.SKIP_ANDROID_MAHJONG){
    await reset(full);await click('四川麻将')
    await find('四种模式',rows=>rows.filter(v=>['血战到底','血流成河','自摸专场','经典川麻'].includes(v.text)&&v.type.endsWith('Button')).length===4&&rows)
    await capture('mahjong');await click('血流成河');await click('开始对局');await button('推荐');await capture('exchange')
    await click('推荐');await click('确认换牌');await button(/推荐/);await capture('missing')
    await click(/推荐/);await wait(1300);await button('自动托管');await capture('mahjong-table')
    await click('记分牌');await label('豆子余额');await back();await back();await button(/继续对局/)
    await shell('am','force-stop',full.androidId);await start(full.androidId);await click(/继续对局/);await button('自动托管')
    console.log('✓ 安卓麻将玩法表、换牌、定缺、记分牌、返回与恢复')
    }
    await reset(full);await button('德州扑克');await capture('full');await click('全屏');await button('退出全屏');await click('退出全屏')
    await click('炸金花');await click('开始对局');await button('看牌');await click('看牌');await capture('three');await back()
    await click('德州扑克');await click('开始对局');await click('确认换桌');await button('自动托管');await capture('texas')
    await shell('cmd','window','user-rotation','lock','1');await wait(1300);await button('自动托管');await capture('texas-landscape')
    await shell('cmd','window','user-rotation','free');await wait(1050);await back();await click('豆子账本');await label(/提前离桌/);await capture('wallet')
    console.log('✓ 安卓棋牌小馆大厅、全屏、炸金花看牌、德州换桌、横竖屏和豆子账本')
  }
}catch(e){await capture('error');throw e}
finally{
  await shell('cmd','window','user-rotation','free')
  await call('reverse','--remove',port)
  mock.api.close()
}
