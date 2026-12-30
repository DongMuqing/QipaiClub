import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'
import {listen} from './mock.mjs'

const url=await listen(app),browser=await chromium.launch({channel:'chrome',headless:true})
const dir='.cache/poker-live';await mkdir(dir,{recursive:true})
const errors=[]
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const react=async(p,name)=>{await click(p,'表情');await click(p,name)}
const names=['竹影','长乐','听风']
const screens=[[1260,890],[390,844],[812,375]]
const namesOfCards=el=>el.locator('.playing-card').evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-label')))
try{
  for(const [kind,size] of [['炸金花',3],['德州扑克',2]]){
    const pages=await Promise.all(screens.map(async([width,height])=>{
      const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
      p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));return p
    }))
    const [host]=pages,each=fn=>Promise.all(pages.map(fn))
    const first=size===3?1:0,second=first+1,third=(first+2)%3
    const shot=(p,label)=>p.screenshot({path:`${dir}/${size}-${label}.png`})
    try{
      await host.goto(url);await click(host,'创建房间');await click(host,kind);await click(host,'3 人桌')
      await host.getByLabel('我的昵称').fill(names[0]);await click(host,'开设房间')
      const link=new URL(await host.locator('.lan-invite code').innerText());link.hostname='127.0.0.1'
      for(const [i,p] of pages.entries())if(i){await p.goto(link.href);await p.getByLabel('我的昵称').fill(names[i]);await click(p,'进入房间');await click(p,'准备')}
      await host.getByText('全员已准备',{exact:true}).waitFor();await click(host,'开始游戏')
      await each(p=>p.locator('.poker-seat.acting').waitFor())
      await click(pages[first],'弃牌')
      await each(async(p,i)=>{
        await p.locator('.folded').waitFor();assert.equal(await p.locator('.folded .poker-name b').innerText(),names[first])
        assert.equal(await p.locator('.other .playing-card:not(.covered)').count(),0)
        await click(p,'记分牌');assert.equal(await p.locator('dialog .covered').count(),size===3?9:4)
        await click(p,'继续对局');assert.equal(await p.locator('.acting .poker-name b').innerText(),names[second])
        assert.equal(await p.locator('.personal .poker-name b').innerText(),names[i])
      })
      await Promise.all([react(pages[first],'鲜花'),react(pages[second],'发火'),react(pages[third],'愤怒')])
      await each(async(p,i)=>{
        for(const [seat,art] of [[first,'flowers'],[second,'fire'],[third,'angry']]){
          const sticker=p.locator(`.seat-${(seat-i+3)%3} .art-${art}`);await sticker.waitFor()
          const [w,h]=await sticker.evaluate(el=>[el.clientWidth,el.clientHeight]);assert(w>=22&&h>=22&&Math.abs(w-h)<2,`${art}: ${w}×${h}`)
        }
        assert.equal(await p.locator('.acting .poker-name b').innerText(),names[second]);await shot(p,'reaction-'+i)
      })
      // Let another player finish while the folded player's menu is still open.
      await click(pages[first],'表情');await click(pages[second],'弃牌')
      const show=await each(async(p,i)=>{
        const modal=p.getByRole('dialog',{name:'本局结算'});await modal.waitFor()
        assert.equal(await p.getByRole('dialog').count(),1);assert.equal(await modal.locator('.covered').count(),0)
        assert.equal(await modal.locator('.score-row small').filter({hasText:/已弃牌/}).count(),2);assert.equal(await modal.locator('.playing-card').count(),3*size)
        if(size===2)assert.equal(await p.locator('.community .playing-card').count(),0)
        const cards=await modal.locator('.score-row:not(.score-labels)').evaluateAll(rows=>rows.map(row=>[row.querySelector('.who').innerText,...Array.from(row.querySelectorAll('.playing-card'),c=>c.getAttribute('aria-label'))]).sort())
        await shot(p,'result-'+i);await click(p,'关闭')
        assert.equal(await p.locator('.playing-card.covered').count(),0)
        assert.equal(await p.locator('.folded .playing-card').count(),size*2)
        for(const [name,...hand] of cards)assert.deepEqual(await namesOfCards(p.locator('.poker-seat').filter({has:p.locator('b',{hasText:name})})),hand)
        return cards
      })
      assert.deepEqual(show[0],show[1]);assert.deepEqual(show[1],show[2]);assert.equal(new Set(show[0].flatMap(r=>r.slice(1))).size,3*size)
      await click(host,'解散确认');await click(host,'确认解散');await host.locator('.lobby').waitFor()
      console.log(`✓ ${kind} 三客户端同时亮表情，弃牌前后保密，结算公开两家弃牌，手机和桌面逐张一致`)
    }catch(e){await each((p,i)=>shot(p,'error-'+i));throw e}
    finally{await each(p=>p.close())}
  }
  assert.deepEqual(errors,[])
}finally{stopRoom();app.close();await browser.close()}
