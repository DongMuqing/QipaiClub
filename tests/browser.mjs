import {pick} from './pick.mjs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {app} from '../scripts/server.mjs'
import {listen, mockApi, testToken} from './mock.mjs'

const mock=mockApi()
const dir='.cache/browser'
await mkdir(dir,{recursive:true})
let browser
try {
  const upstream=await listen(mock.api)
  const base=await listen(app)
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true})
  const page=await browser.newPage({viewport:{width:1280,height:880},reducedMotion:'reduce'})
  // Deterministic decks keep the UI tests reproducible even after a reload.
  await page.addInitScript(()=>{let seed=571004;Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)})
  const errors=[]
  page.setDefaultTimeout(5500)
  page.on('pageerror',e=>errors.push(e.message))
  let expectedHttpError=0
  page.on('console',m=>{
    if(expectedHttpError && m.text().includes(`the server responded with a status of ${expectedHttpError}`)&&m.location().url.endsWith('/api/move'))return
    if(['error','warning'].includes(m.type()))errors.push(m.text())
  })
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
  const click=async(name,scope=page)=>button(name,scope).click()
  const modal=page.getByRole('dialog')
  const shot=async(name)=>page.screenshot({path:`${dir}/${name}.png`,timeout:20000})
  const resize=async(width,height)=>{
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))))
    await page.waitForTimeout(160)
  }
  const sizes=[[1600,1000],[1920,1080],[1366,768],[1280,880],[1024,768],[891,860],[800,800],[768,1024],[700,700],[640,820],[430,932],[390,844],[375,667],[320,568],[844,390],[667,375],[568,320],[740,510],[896,414],[980,500],[1050,710]]
  async function layout(label){
    const geometry=await page.evaluate(()=>{
      const out=[]
      const rect=s=>document.querySelector(s)?.getBoundingClientRect()
      const hit=(a,b)=>a&&b&&a.top<b.bottom-1&&a.left<b.right-1&&a.bottom>b.top+1&&a.right>b.left+1
      const nav=[...document.querySelectorAll('nav button')].map(el=>el.getBoundingClientRect())
      if(nav.some((item,i)=>hit(item,nav[i+1])))out.push('nav overlap')
      if(hit(rect('.brand'),rect('nav'))||hit(rect('nav'),rect('.header-tools')))out.push('header overlap')
      if(rect('.poker-seat')){
        const players=[...document.querySelectorAll('.poker-seat')].map(n=>n.getBoundingClientRect())
        const center=rect('.desk-middle')
        for(const [i,r] of players.entries()){
          if(hit(r,center))out.push(`player${i} center`)
          if(hit(r,rect('.poker-bar'))||hit(r,rect('.poker-top')))out.push(`player${i} control`)
          if(players.slice(i+1).some(q=>hit(q,r)))out.push(`two seats ${i}`)
        }
        const buttons=[...document.querySelectorAll('.poker-buttons button')].map(n=>n.getBoundingClientRect())
        for(const b of buttons)if(hit(b,rect('.my-stake'))||hit(b,rect('.bot-control')))out.push('bet overlap')
      }
      if(rect('.lobby')&&document.querySelector('.lobby').scrollWidth>innerWidth+2)out.push('lobby width')
      const actions=rect('.actions'),tools=rect('.toolbox'),hand=rect('.hand'),info=rect('.round-info'),header=rect('header'),seat=rect('.pos-0')
      for(const [a,b,key] of [[tools,hand,'tools-hand'],[seat,hand,'seat-hand'],[seat,actions,'seat-actions'],[tools,actions,'tools-actions'],[actions,hand,'actions-hand'],[info,rect('.pos-2'),'info-seat'],[header,rect('.pos-2'),'header-seat'],[rect('.received'),tools,'received-tools']]) if (hit(a,b))out.push(key)
      for(const s of ['.profile','.actions','.hand','.toolbox','.missing-tag','nav button','.header-tools button','.received','.hand-tile','.seat-action','.poker-name','.poker-bar .btn','.poker-top button']){
        for(const e of document.querySelectorAll(s)){
          const r=e.getBoundingClientRect()
          if(r.left < -1 || r.right > innerWidth+1 || r.bottom>innerHeight+1 || r.top<-1)out.push(s+' out of bounds')
        }
      }
      return [...new Set(out)]
    })
    if(geometry.length){
      console.log('layout',label,geometry)
      errors.push(label+' '+geometry.join(', '))
      if(process.env.SHOTS)await shot('error-'+label)
    }
  }
  const checkSizes=async label=>{for(const [w,h] of sizes){await resize(w,h);await layout(`${label}-${w}x${h}`)}await resize(1280,880)}
  const gameData=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cm.v1.hall.all.v2')||'null'))
  const fast=async(speed=48)=>{
    await page.evaluate(speed=>localStorage.setItem('cm.v1.preferences',JSON.stringify({...JSON.parse(localStorage.getItem('cm.v1.preferences')),speed,sound:false})),speed)
    await page.reload();await page.locator('.lobby').waitFor()
  }
  const resume=async()=>page.locator('.resume').click()
  await page.goto(pathToFileURL('dist/full/index.html').href);await page.locator('.lobby').waitFor()
  const startMode=async mode=>{await click('麻将玩法表');await click(mode,modal);await click('开始对局',modal)}
  await click('麻将玩法表');assert.equal(await modal.locator('.variants tbody tr').count(),4)
  await shot('mahjong');await checkSizes('mahjong')
  await click('血流成河',modal);assert.equal(await button('血流成河',modal).getAttribute('aria-pressed'),'true');await click('取消',modal)
  await click('游戏设置');await click('5',modal);await click('保存设置',modal)
  await startMode('血流成河');await page.locator('.hand').waitFor()
  assert.match(await page.locator('.round-info').innerText(),/血流成河/)
  assert.equal((await gameData()).table.g.rules.base,5)
  await click('大厅');await startMode('经典川麻');await click('取消',modal);await resume()
  assert.match(await page.locator('.round-info').innerText(),/血流成河/)
  await click('大厅');await startMode('经典川麻');await click('确认换桌',modal)
  await page.locator('.missing-button').first().waitFor();await click('大厅');await startMode('自摸专场');await click('确认换桌',modal)
  assert.match(await page.locator('.round-info').innerText(),/自摸专场/)
  console.log('✓ 麻将玩法表、四种玩法、换桌确认及取消')
  await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()})
  await fast();assert.equal(await page.locator('.game-choice').count(),3)
  await shot('lobby');await checkSizes('lobby')
  await click('四川麻将');await click('血战到底',modal);await shot('modes');await click('开始对局',modal)
  await page.locator('.hand').waitFor();assert.equal(await page.locator('.hand-tile').count(),14)
  assert.equal(await page.locator('.lcd strong').innerText(),'55')
  await click('推荐');assert.equal(await page.locator('.raised').count(),3)
  await shot('exchange');await checkSizes('exchange')
  await click('确认换牌');await page.locator('.missing-button').first().waitFor()
  assert.equal(await page.locator('.incoming').count(),3)
  await shot('missing');await checkSizes('missing')
  await page.locator('.missing-button').filter({hasText:'推荐'}).click()
  await page.locator('.hand-tile:enabled').first().waitFor()
  await checkSizes('play')
  const hand=await page.locator('.hand-tile').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))
  await page.reload();await resume();await page.locator('.hand').waitFor()
  assert.deepEqual(await page.locator('.hand-tile').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),hand)
  await click('出牌提示');await click('出牌')
  await click('自动托管')
  await page.getByRole('dialog',{name:'本局结算'}).waitFor({timeout:42000})
  await shot('settled')
  const scores=await modal.locator('.score-row>strong').allInnerTexts()
  assert.equal(scores.map(Number).reduce((a,b)=>a+b),40000)
  await click('牌局记录',modal);await click('计分',modal);await click('关闭',modal)
  await click('本局结算');await click('下一局',modal)
  await button('推荐').waitFor()
  await click('牌局记录');await pick(modal.getByLabel('选择牌局'),'1');await click('关闭',modal)
  console.log('✓ 本地文件、换牌、定缺、保存与恢复、记分、托管、结算、历史与下一局')

  await click('大厅');await click('豆子账本');await modal.getByText(/血战到底.*第 1 局/).waitFor();await click('关闭',modal)
  await click('炸金花');await click('4 人桌',modal);await click('开始对局',modal);await click('确认换桌',modal);await button('看牌').waitFor()
  await checkSizes('three');await shot('three')
  assert.equal(await page.locator('.seat-0 .covered').count(),3)
  await click('看牌');assert.equal(await page.locator('.seat-0 .covered').count(),0)
  await click('记分牌');assert.equal(await modal.locator('.covered').count(),9);await click('继续对局',modal)
  await click('加注');await modal.locator('.compare-choices button').first().click()
  await click('自动托管');await page.getByRole('dialog',{name:'本局结算'}).waitFor({timeout:12000});await shot('three-settled')
  assert.equal((await gameData()).balances.reduce((a,b)=>a+b),40000)
  await click('关闭',modal);await click('大厅');await click('德州扑克');await click('4 人桌',modal);await click('开始对局',modal)
  await button('全下').waitFor();await shot('texas');await checkSizes('texas')
  await click('全下');await click('取消',modal)
  await click('加注');await modal.getByLabel('本轮总投入').fill('1');assert(await modal.locator('.btn.gold').last().isDisabled())
  await modal.getByLabel('本轮总投入').fill('99');await modal.locator('.modal-footer .btn.gold').click()
  await click('记分牌');await click('牌局记录',modal);await click('关闭',modal)
  await click('自动托管');await page.getByRole('dialog',{name:'本局结算'}).waitFor({timeout:14000});await shot('texas-settled')
  assert.equal((await gameData()).balances.reduce((a,b)=>a+b),40000)
  await click('关闭',modal);await click('大厅');await click('豆子账本');await shot('wallet')
  assert((await modal.innerText()).includes('德州扑克')&&(await modal.innerText()).includes('炸金花'))
  await click('关闭',modal);console.log('✓ 两种扑克开局、看牌、加注、全下确认、托管、历史与跨玩法豆子账本')
  await page.goto(base);await page.locator('.lobby').waitFor()
  await click('游戏设置');await click('快速',modal);await click('保存设置')
  await click('AI 供应商');await shot('providers')
  await click('自定义供应商',modal);await modal.getByLabel('供应商名称').fill('Local Relay');await modal.getByLabel('API 地址').fill(`${upstream}/v1/chat/completions/`)
  await modal.getByLabel('API Token',{exact:true}).fill('Bearer '+testToken)
  await modal.getByLabel('模型 ID').fill('custom-relay');await click('获取模型',modal)
  await pick(modal.getByLabel('可用模型',{exact:true}),'test-model');assert.equal(await modal.locator('.model-tip').count(),0)
  await click('测试连接',modal);await modal.locator('.success').waitFor()
  await pick(modal.getByLabel('接口协议'),'responses');await click('测试连接',modal);await modal.locator('.success').waitFor()
  await pick(modal.getByLabel('接口协议'),'openai');await modal.getByLabel('模型 ID').fill('sse-model')
  await click('测试连接',modal);await modal.locator('.success').waitFor()
  assert.deepEqual(mock.calls.map(c=>c.mode),['list','openai','responses','openai']);mock.calls.length=0
  expectedHttpError=404;await modal.getByLabel('模型 ID').fill('missing-model');await click('测试连接',modal);await modal.getByText(/模型不可用/).waitFor()
  expectedHttpError=401;await modal.getByLabel('API Token',{exact:true}).fill('bad-local-key');await click('获取模型',modal);await modal.getByText(/Token 无效/).waitFor()
  expectedHttpError=0;await click('返回',modal);console.log('✓ 中转站模型列表、Bearer、完整接口 URL、Responses、流式响应、401 与模型报错')
  const models=['OpenAI','Anthropic','Google Gemini']
  const seatNames=['右家','对家','左家']
  for (const [idx,name] of models.entries()) {
    await click(name,modal)
    await modal.getByLabel('API 地址').fill(`${upstream}/v1`)
    await modal.getByLabel('模型 ID').fill('test-model')
    await modal.getByLabel('API Token',{exact:true}).fill(testToken)
    for (const [index,seat] of seatNames.entries())await modal.getByRole('checkbox',{name:seat}).setChecked(index===idx)
    await click('测试连接',modal)
    await modal.getByText('已连接，模型返回了有效的操作编号。').waitFor()
    await click('保存',modal)
  }
  await shot('providers-connected')
  assert.deepEqual(mock.calls.map(c=>c.mode),['openai','anthropic','gemini'])
  assert(!(await modal.innerText()).includes(testToken))
  const sw=modal.getByRole('switch',{name:'启用OpenAI'})
  await sw.click();assert.equal(await sw.getAttribute('aria-checked'),'false');await sw.click()
  await click('返回大厅',modal)
  mock.latency(1100)
  await page.reload();await click('四川麻将');await click('开始对局',modal);await page.locator('.model-tag').first().waitFor();await shot('remote')
  assert.equal(await page.locator('.model-tag').count(),3)
  await click('推荐')
  for(let i=0;i<40 && mock.calls.length<6;i++)await page.waitForTimeout(50)
  assert.equal(mock.calls.length,6);mock.latency(0);await click('记分牌')
  await page.waitForTimeout(1200)
  assert.equal(mock.calls.length,6)
  await click('继续对局',modal)
  await page.waitForFunction(()=>document.querySelectorAll('.ready-tag').length===3)
  assert.equal(await page.locator('.raised').count(),3);await click('确认换牌')
  await page.locator('.missing-button').first().waitFor()
  assert.deepEqual(mock.calls.slice(3,6).map(c=>c.mode).sort(),['anthropic','gemini','openai'])
  for(const {game} of mock.calls.slice(3,6)){
    assert.equal(game.牌桌.filter(p=>p.手牌).length,1)
    assert(game.可选操作.every(o=>o.includes('换出')))
  }
  await page.waitForFunction(()=>document.querySelectorAll('.ready-tag').length===3)
  assert.equal(await page.locator('.missing-tag').count(),0)
  for(const {game} of mock.calls.slice(6,9))assert(game.牌桌.every(p=>!p.缺))
  await page.locator('.missing-button').filter({hasText:'推荐'}).click()
  await page.locator('.hand-tile:enabled').first().waitFor()
  assert.equal(mock.calls.length,9)
  mock.badOutput(true)
  await click('出牌提示');await click('出牌')
  await page.waitForFunction(()=>document.querySelectorAll('.model-tag').length<3)
  await click('AI 供应商');await modal.getByText(/已切换到本地 AI/).first().waitFor()
  await modal.locator('.edit-provider').first().click();await click('删除供应商',modal);await click('确认删除',modal)
  await modal.locator('.provider-item').first().waitFor();assert.equal(await modal.locator('.provider-item').count(),2)
  await click('返回牌桌',modal)
  console.log('✓ 本地服务、三种 API 协议、模型分配、合法操作、断线回退与移除')
  await click('大厅');mock.badOutput(false);mock.calls.length=0
  await fast();await click('炸金花');await click('开始对局');await click('确认换桌')
  await button('看牌').waitFor();await click('看牌');await click('自动托管')
  await page.getByRole('dialog',{name:'本局结算'}).waitFor({timeout:15000})
  assert(mock.calls.some(c=>c.game?.当前阶段))
  for(const {game} of mock.calls){
    const own=game.牌桌[game.你的座位]
    assert.equal(game.牌桌.filter(s=>s.手牌).length,Number(own.已看牌))
    assert.equal(!!own.手牌,own.已看牌)
  }
  await click('关闭',modal);await click('大厅');mock.calls.length=0
  await click('德州扑克');await click('开始对局');await click('自动托管')
  await page.getByRole('dialog',{name:'本局结算'}).waitFor({timeout:15000})
  assert(mock.calls.some(c=>c.game?.当前阶段))
  for(const {game} of mock.calls){
    assert.equal(game.牌桌.filter(s=>s.手牌).length,1)
    assert.equal(game.牌桌[game.你的座位].手牌.length,2)
    assert([0,3,4,5].includes(game.公共牌.length))
  }
  assert(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes(testToken))
  console.log('✓ 外部模型完整参与炸金花和德州，未看牌及其他玩家底牌未发送，长期存储无明文 Token')
  assert.deepEqual(errors,[])
  console.log(`✓ ${sizes.length} 种窗口尺寸 × 大厅、麻将、炸金花和德州，无控制台异常`)
}catch(e){console.log('浏览器测试失败');throw e}finally{
  await browser?.close();app.close();mock.api.close()
}
