import {call,shell,wait,clickBelow as visible,button,label,click,fill,capture,reset} from './avd.mjs'
import {strict as assert} from 'node:assert'
import {execFile} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {promisify} from 'node:util'
import {editions} from '../scripts/editions.mjs'

// Real application shells at both ends. Redirect just the dedicated game port
// between loopback on the emulator and loopback on the Windows host.
const [full]=editions
const native=async (ed,role,code,interact,port=18337)=>{
  const dir='.cache/desktop-test-'+ed.key,prefix=`${dir}/lan-${code}`
  const job=promisify(execFile)(resolve(ed.out,ed.name+'.exe'),['--self-test'],{windowsHide:true,timeout:200000,env:{...process.env,CHUANMA_TEST_JOIN:`http://127.0.0.1:${port}/#${code}`,CHUANMA_TEST_ROLE:role}})
  try{
    await Promise.all([job,interact(prefix)])
    assert.equal(await readFile(prefix+'-result.txt','utf8'),role+' OK')
  }catch(e){
    if(e.code===1)console.error(await readFile(dir+'/failure.txt','utf8'))
    if(job.child.exitCode===null)job.child.kill()
    throw e
  }
}
try{
  if(!process.env.NO_DESKTOP_HOST){
    await reset(full);await click('加入房间')
    const tag=String(Math.floor(Math.random()*900000+100000))
    await native(full,'host',tag,async prefix=>{
      let address
      for(let i=0;i<120;i++){
        try{address=new URL(await readFile(prefix+'.txt','utf8'));break}catch{await wait(180)}
      }
      assert.equal(address?.hostname,'127.0.0.1')
      // Preserve the destination port in the HTTP Host header as well as TCP.
      const mapped='tcp:'+address.port
      await call('reverse',mapped,mapped)
      try{
        await fill(1,address.host);await fill(2,address.hash.slice(1));await visible('进入房间');await visible('准备')
        await button('推荐');await capture('native-guest');await click('推荐');await click('确认换牌');await label('房间已解散')
      }finally{await call('reverse','--remove',mapped)}
    })
    console.log('✓ Windows 开设麻将房，安卓棋牌小馆作为真人客席换牌、收到解散通知')
  }
  if(!process.env.NO_DESKTOP_GUEST){
    await reset(full);await click('创建房间');await visible('开设房间')
    const invite=new URL((await label(/^http:\/\/.*:\d+\/#\d{6}$/)).text),pin=invite.hash.slice(1),port='tcp:'+invite.port
    await call('forward',port,port)
    try{
      await native(full,'guest',pin,async()=>{
        await label('已准备');await visible('开始游戏');await click('补齐开局');await button('推荐');await capture('native-host')
        await click('推荐');await click('确认换牌');await click(/推荐/);await label(/代打/)
      },invite.port)
      console.log('✓ 安卓开设麻将房，Windows 棋牌小馆加入、换牌、定缺并离开，空位由 AI 代打')
    }finally{await call('forward','--remove',port);await shell('am','force-stop',full.androidId)}
  }
}catch(e){await capture('native-error');throw e}
