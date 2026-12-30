import {call,shell,wait,tap,capture,click,button,label,start,reset} from './avd.mjs'
import {editions} from '../scripts/editions.mjs'
import {strict as assert} from 'node:assert'

const full=editions[0]
const file='chuanma-theme.png',dest='/sdcard/Download/'+file
async function fromDocuments(){
  for(let n=0;n<6;n++){
    const xml=await call('exec-out','uiautomator','dump','/dev/tty')
    for(const [node] of xml.matchAll(/<node [^>]+>/g)){
      if(!node.includes('documentsui')||!node.includes('chuanma-theme'))continue
      const [l,t,r,b]=node.match(/bounds="([^"]+)"/)[1].match(/\d+/g).map(Number)
      if(r<=l||b<=t)continue
      await tap({x:(l+r)>>1,y:(t+b)>>1,visible:true});return
    }
    await wait(700)
  }
  throw new Error('未在系统文件选择器中找到测试图')
}
try{
  await reset(full);await button('更换外观');await capture('art-source')
  await call('push','.cache/android/results/art-source.png',dest)
  await shell('am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file://'+dest)
  await click('更换外观');await button('选择图片');await capture('art-library')
  await click('选择图片');await wait(900);await fromDocuments()
  await button('使用图片');await capture('art-crop');await click('使用图片');await button('恢复此图');await click('保存外观')
  await button('创建房间');await shell('am','force-stop',full.androidId);await start(full.androidId)
  await click('更换外观');assert.ok(await button('恢复此图'));await capture('art-reopened')
  await click('恢复此图');await click('保存外观');await label('游戏大厅')
  console.log('✓ Android 系统选图、预览、保存、强制关闭后读取和单图恢复')
}catch(e){await capture('art-error');throw e}
