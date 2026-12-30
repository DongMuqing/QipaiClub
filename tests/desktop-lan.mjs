import {pick} from './pick.mjs'
import {chromium} from 'playwright-core'
import {execFile} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {promisify} from 'node:util'
import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'
import {setTimeout as wait} from 'node:timers/promises'
import {editions} from '../scripts/editions.mjs'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'
import {listen} from './mock.mjs'

const url=await listen(app)
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=async()=>{const p=await browser.newPage({reducedMotion:'reduce'});p.setDefaultTimeout(19500);return p}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
try{
  for(const {key,name,out} of editions){
    const dir='.cache/desktop-test-'+key
    const host=await page(),peer=await page()
    await host.goto(url);await click(host,'创建房间');await pick(host.getByLabel('真人席位'),'2');await click(host,'开设房间')
    const address=new URL(await host.locator('.lan-invite code').innerText());address.hostname='127.0.0.1'
    const id=`${dir}/lan-${address.hash.slice(1)}`
    const job=promisify(execFile)(resolve(out,name+'.exe'),['--self-test'],{windowsHide:true,timeout:88000,env:{...process.env,CHUANMA_TEST_JOIN:address.href}})
    const interactive=async()=>{
      let dest=''
      for(let i=0;i<180;i++){
        try{dest=await readFile(id+'.txt','utf8');if(dest.startsWith('http://'))break}catch{}
        await wait(100)
      }
      const invite=new URL(dest);assert.equal(invite.hostname,'127.0.0.1');assert.notEqual(invite.port,address.port)
      await peer.goto(dest);await click(peer,'进入房间');await click(peer,'准备');await click(peer,'推荐');await click(peer,'确认换牌')
      await peer.getByRole('alert').filter({hasText:'房间已解散'}).waitFor()
      await click(host,'开始游戏');await click(host,'推荐');await click(host,'确认换牌');await host.locator('.missing-button').first().waitFor()
      await host.locator('.missing-button').first().click()
      await host.locator('.profile.pos-1 .profile-name').filter({hasText:'代打'}).waitFor({timeout:8000})
      await click(host,'解散确认');await click(host,'确认解散');await host.locator('.lobby').waitFor()
    }
    try{
      await Promise.all([job,interactive()]);assert.equal(await readFile(id+'-result.txt','utf8'),'host and guest OK')
      console.log(`✓ ${name} EXE 和浏览器互为房主，双方完成换三张，解散、离桌正常`)
    }catch(e){
      await host.screenshot({path:dir+'/host-error.png'});await peer.screenshot({path:dir+'/peer-error.png'})
      if(e.code===1)console.error(await readFile(dir+'/failure.txt','utf8'))
      throw e
    }finally{await host.close();await peer.close()}
  }
}finally{stopRoom();app.close();await browser.close()}
