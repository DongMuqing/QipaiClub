import {strict as assert} from 'node:assert'
import {chromium} from 'playwright-core'
import {app} from '../scripts/server.mjs'
import {stopRoom} from '../scripts/lan.mjs'
import {listen} from './mock.mjs'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

// One browser process, separate cookie, cache and session storage per seat.
const url=await listen(app),browser=await chromium.launch({channel:'chrome',headless:true})
const dir='.cache/lan-full';await mkdir(dir,{recursive:true})
const errors=[]
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const click=(p,name)=>btn(p,name).click()
const labels=['清风','竹影','云裳','锦书','流星','九霄','轻舟','长乐','飞雪']
const provide=async i=>{
  const viewport=i===0?{width:1440,height:940}:i%2?{width:390,height:844}:{width:840,height:390}
  const p=await browser.newPage({viewport,reducedMotion:'reduce'})
  p.setDefaultTimeout(17000);p.on('pageerror',e=>errors.push(e.message))
  return p
}
try{
  for(const [kind,count] of [['炸金花',8],['德州扑克',9]]){
    const host=await provide(0),others=[]
    try{
      await host.goto(url);await click(host,'创建房间');await click(host,kind);await click(host,count+' 人桌')
      await host.getByLabel('连续局数').fill('1');await host.getByLabel('初始金币').fill('12345');await host.getByLabel('我的昵称').fill(labels[0]);await click(host,'开设房间')
      const invite=new URL(await host.locator('.lan-invite code').innerText());invite.hostname='127.0.0.1'
      const join=async(i)=>{
        const p=await provide(i);others.push(p)
        if(i===1){
          // Redirecting a standalone HTML guest should carry its chosen name and face.
          await p.goto(pathToFileURL('dist/full/index.html').href);await click(p,'加入房间')
          await p.getByLabel('房主地址或邀请链接').fill(invite.href)
        }else await p.goto(invite.href)
        await p.getByLabel('我的昵称').fill(labels[i]);await click(p,'头像 '+(i+1));await click(p,'进入房间')
        await btn(p,'准备').waitFor();assert.equal(await p.locator('.member.self b').textContent(),labels[i]+'（我）')
        await click(p,'准备')
      }
      await join(1)
      await Promise.all(Array.from({length:count-2},(_,i)=>join(i+2)))
      const all=[host,...others]
      await host.getByText('全员已准备',{exact:true}).waitFor()
      assert.equal(await host.locator('.member').count(),count)
      assert.deepEqual(new Set(await host.locator('.member b').allTextContents().then(lines=>lines.map(l=>l.replace('（我）','')))),new Set(labels.slice(0,count)))
      await click(host,'开始游戏')
      await Promise.all(all.map(async p=>{
        await btn(p,'自动托管').waitFor()
        const seatList=await p.locator('.poker-seat .poker-name b').allTextContents()
        assert.deepEqual(new Set(seatList),new Set(labels.slice(0,count)))
        assert.equal(await p.locator('.other .playing-card:not(.covered)').count(),0)
        assert.equal(await p.locator('.personal .covered').count(),count===8?3:0)
      }))
      await host.screenshot({path:`${dir}/seats-${count}.png`})
      const hand=await others[0].locator('.personal .playing-card').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))
      await others[0].reload();await btn(others[0],'自动托管').waitFor()
      assert.deepEqual(await others[0].locator('.personal .playing-card').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),hand)
      // Send actual UI commands from each client. All opponents act in seat order.
      if(count===9){
        for(const turn of [3,4,5,6,7,8,0,1,2]){
          const names=await host.locator('.poker-name b').allTextContents()
          const active=all.find(p=>p.localName===names[turn])||await (async()=>{
            for(const p of all){
              p.localName=await p.locator('.personal .poker-name b').textContent()
              if(p.localName===names[turn])return p
            }
          })()
          if(turn===2)await click(active,'过牌')
          else await active.locator('.poker-buttons .btn').filter({hasText:/跟注/}).click()
        }
        await Promise.all(all.map(p=>p.locator('.community .playing-card').first().waitFor()))
        const boards=await Promise.all(all.map(p=>p.locator('.community .playing-card').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))))
        for(const board of boards){assert.deepEqual(board,boards[0]);assert.equal(board.length,3)}
        await host.screenshot({path:`${dir}/flop.png`})
      }
      await Promise.all(all.map(p=>click(p,'自动托管')))
      await Promise.all(all.map(p=>p.getByRole('dialog',{name:'本局结算'}).waitFor({timeout:114000})))
      const outcomes=await Promise.all(all.map(p=>p.locator('.score-row:not(.score-labels)').evaluateAll(rows=>rows.map(row=>[row.querySelector('.who').innerText,Number(row.querySelector(':scope > strong').innerText)]).sort())))
      assert.equal(outcomes[0].length,count);assert.equal(outcomes[0].reduce((n,v)=>n+v[1],0),12345*count)
      for(const score of outcomes)assert.deepEqual(score,outcomes[0])
      const showdown=await Promise.all(all.map(p=>p.locator('.score-row:not(.score-labels)').evaluateAll(rows=>rows.map(row=>[row.querySelector('.who').innerText,...Array.from(row.querySelectorAll('.playing-card'),x=>x.getAttribute('aria-label'))]).sort())))
      for(const hands of showdown){
        assert.deepEqual(hands,showdown[0]);assert(hands.every(h=>h.length===(count===8?4:3)&&!h.includes('暗牌')))
        assert.equal(new Set(hands.flatMap(h=>h.slice(1))).size,count*(count===8?3:2))
      }
      await host.screenshot({path:`${dir}/settled-${count}.png`})
      await others[0].screenshot({path:`${dir}/settled-phone-${count}.png`})
      for(const [width,height] of [[1440,940],[1366,768]]){
        await host.setViewportSize({width,height})
        assert(await host.locator('.poker-scores .modal-body').evaluate(el=>{
          const b=el.getBoundingClientRect()
          return Array.from(el.querySelectorAll('.score-row .playing-card')).every(card=>{
            const r=card.getBoundingClientRect();return r.left>=b.left&&r.right<=b.right&&r.top>=b.top&&r.bottom<=b.bottom
          })
        }),`底牌超出可见区域 ${count} 人 ${width}×${height}`)
      }
      await click(host,'返回房间');await click(host,'解散房间');await click(host,'确认解散')
      await host.locator('.lobby').waitFor();await Promise.all(others.map(p=>p.getByRole('alert').filter({hasText:'房间已解散'}).waitFor()))
      console.log(`✓ ${kind} ${count} 个独立客户端全部入座、同局操作、刷新续座、逐人逐项核对结算、同时离房`)
    }catch(e){await host.screenshot({path:dir+'/error.png'});if(others[0])await others[0].screenshot({path:dir+'/error-phone.png'});throw e}
    finally{await Promise.all([host,...others].map(p=>p.close()))}
  }
  assert.deepEqual(errors,[])
}finally{stopRoom();await browser.close();app.close()}
