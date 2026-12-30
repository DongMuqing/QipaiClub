import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {listen,mockApi,testToken} from './mock.mjs'
import {app} from '../scripts/server.mjs'
import {pick} from './pick.mjs'

const dir='.cache/picker';await mkdir(dir,{recursive:true})
const server=mockApi(),url=await listen(app),api=await listen(server.api)
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:455,height:1003},hasTouch:true,deviceScaleFactor:1.5})
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000)
const btn=name=>page.getByRole('button',{name,exact:true}),go=name=>btn(name).click()
const sheet=page.locator('dialog.choice-sheet[open]')
const capture=name=>page.screenshot({path:`${dir}/${name}.png`,animations:'disabled'})
const fit=async()=>{
  const bad=await sheet.evaluate(el=>[el,...el.querySelectorAll('.choice-card,.choice-list,button')].filter(e=>{
    const b=e.getBoundingClientRect()
    return e.scrollWidth>e.clientWidth+1||b.left<0||b.right>innerWidth+1||e===el&&(b.top<0||b.bottom>innerHeight)
  }).map(e=>[innerWidth,innerHeight,e.className,e.innerText.slice(0,20)]))
  assert.deepEqual(bad,[])
  assert.equal(await page.locator('select').count(),0)
}
const size=(width,height)=>page.setViewportSize({width,height})
const read=name=>btn(name).getAttribute('value')
try{
  await page.goto(url);await go('创建房间');await go('德州扑克');await go('16 局');await go('真人席位')
  assert.equal(await sheet.getByRole('option').count(),5);await fit();await capture('seats')
  assert.match(await sheet.getByRole('option',{selected:true}).innerText(),/全员真人/)
  await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');assert.equal(await read('真人席位'),'5')
  await go('真人席位');await page.keyboard.press('Home');await page.keyboard.press('Escape');assert.equal(await read('真人席位'),'5')
  assert(await btn('真人席位').evaluate(b=>document.activeElement===b))
  await go('真人席位');await page.mouse.click(4,4);await sheet.waitFor({state:'hidden'});assert.equal(await read('真人席位'),'5')
  await go('9 人桌');await go('真人席位')
  for(const [w,h] of [[320,568],[360,640],[390,844],[568,320],[844,390],[1300,856]]){
    await size(w,h);await fit();await capture('seats-'+w)
  }
  await page.evaluate(()=>window.gameBack());await sheet.waitFor({state:'hidden'});assert.equal(await read('真人席位'),'5')
  await pick(btn('真人席位'),'2');await page.getByText('共 9 人 · 7 位本地 AI').waitFor()
  await size(390,844);await go('摇骰子');await go('房间人数上限');await fit();await capture('capacity');await go('关闭选项')
  await pick(btn('房间人数上限'),9);assert.equal(await read('房间人数上限'),'9');await go('返回大厅')
  console.log('✓ 人数与 AI 配比、横竖屏、方向键、遮罩、取消与安卓返回')
  // Simulate a previously saved preset on a loopback test service. The old
  // seat, credential handle, model, protocol and URL must remain usable.
  await page.evaluate(({api,testToken})=>{
    const id='old-setup'
    localStorage.setItem('cm.v1.ai',JSON.stringify({seats:['',id,'',''],providers:[{id,kind:'openrouter',name:'Old provider',model:'grok-4.7',protocol:'openai',url:api+'/v1',enabled:true,remembered:false}]}))
    sessionStorage.setItem('cm.token.'+id,testToken)
  },{api,testToken});await page.reload();await go('AI 供应商');await page.locator('.edit-provider').click()
  assert.equal(await page.getByLabel('API 地址').inputValue(),api+'/v1');assert.equal(await page.getByLabel('模型 ID',{exact:true}).inputValue(),'grok-4.7')
  assert(await page.getByRole('checkbox',{name:'右家'}).isChecked());await go('测试连接');await page.locator('.success').waitFor()
  assert.equal(server.calls.at(-1).model,'grok-4.7')
  await go('接口协议');await fit();await capture('protocol');await page.evaluate(()=>window.gameBack());await sheet.waitFor({state:'hidden'})
  await btn('保存').waitFor();await go('模型厂商');await fit();await capture('brand')
  const search=page.getByLabel('搜索模型厂商');await search.fill('not-found');await sheet.getByRole('status').waitFor();await search.fill('deep')
  await page.keyboard.press('Enter');assert.equal(await read('模型厂商'),'deepseek');await go('保存')
  await go('右家模型');await fit();await capture('seating');await go('关闭选项');await pick(btn('右家模型'),'');assert.equal(await read('右家模型'),'')
  await pick(btn('右家模型'),'old-setup');await page.locator('.providers-modal .modal-footer .btn').click();await page.reload();await go('AI 供应商')
  assert.equal(await read('右家模型'),'old-setup');assert.doesNotMatch(await page.locator('.providers-modal').innerText(),/中转|OpenRouter/i)
  await page.getByLabel('查找供应商').fill('OpenRouter');await page.getByText('未找到匹配项，可添加自定义供应商。').waitFor()
  assert.deepEqual(errors,[]);console.log('✓ 旧配置升级可用、嵌套弹窗退出、搜索、快捷选择与分座保存')
  // Check the longest supported model ID and a disabled seat on a narrow phone.
  await page.evaluate(()=>{
    const ai=JSON.parse(localStorage.getItem('cm.v1.ai'))
    ai.providers.push({...ai.providers[0],id:'offline-model',model:'grok-'+('x'.repeat(235)),enabled:false})
    localStorage.setItem('cm.v1.ai',JSON.stringify(ai))
  })
  await size(320,568);await page.reload();await go('AI 供应商');await go('右家模型');await fit()
  const disabled=sheet.getByRole('option',{disabled:true})
  assert.equal(await disabled.count(),1);assert.match(await disabled.innerText(),/已关闭/)
  await page.keyboard.press('End');await page.keyboard.press('Enter');assert.equal(await read('右家模型'),'old-setup')
  await go('右家模型');await page.keyboard.press('Home');await page.keyboard.press('Enter');assert.equal(await read('右家模型'),'')
  assert.deepEqual(errors,[]);console.log('✓ 超长模型名称自动折行，键盘跳过已关闭的座位选项')
}catch(e){await capture('error');throw e}
finally{await browser.close();app.close();server.api.close()}
