import {pick} from './pick.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {app} from '../scripts/server.mjs'
import {listen,mockApi,testToken} from './mock.mjs'

// Isolated local API only. Exercise the real provider UI and move pipeline.
const mock=mockApi(),url=await listen(app),relay=await listen(mock.api)
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1200,height:936},reducedMotion:'reduce'})
const dir='.cache/grok';await mkdir(dir,{recursive:true})
const errors=[]
page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message))
const dialog=page.getByRole('dialog')
const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
const model=id=>dialog.getByLabel('模型 ID',{exact:true}).fill(id)
const test=async(selector='.success')=>{await click('测试连接',dialog);await dialog.locator(selector).waitFor()}
const protocol=p=>pick(dialog.getByLabel('接口协议'),p)
const check=name=>dialog.getByRole('checkbox',{name,exact:true})
const last=()=>mock.calls.at(-1)
const capture=name=>page.screenshot({path:`${dir}/${name}.png`})
try{
  await page.goto(url);await click('AI 供应商');await click('自定义供应商',dialog)
  await dialog.getByLabel('供应商名称').fill('x')
  await dialog.getByLabel('API 地址').fill(relay+'/v1')
  await dialog.getByLabel('API Token',{exact:true}).fill(testToken)
  await model('grok-4.7');await click('获取模型',dialog);await dialog.getByLabel('可用模型',{exact:true}).waitFor()
  for(const seat of ['右家','对家','左家'])await check(seat).uncheck()
  for(let i=5;i<=9;i++)await check(i+' 号位').check()
  await dialog.getByText(/已选座位只在扑克桌生效/).waitFor()
  await test();assert.deepEqual(last().range,[0,1,2]);assert.equal(last().model,'grok-4.7');assert.equal(last().mode,'openai')
  await capture('poker-seats')
  await protocol('responses');await test();assert.deepEqual(last().range,[0,1,2]);assert.equal(last().mode,'responses')
  await protocol('openai');await model('grok-no-format');let count=mock.calls.length;await test()
  assert.equal(mock.calls.length,count+2);assert.deepEqual(mock.calls[count].range,[0,1,2]);assert.equal(last().range,undefined);assert(last().number)
  await test();assert.equal(mock.calls.length,count+3);assert(last().number)
  await model('grok-auth');count=mock.calls.length;await test('.error');assert.equal(mock.calls.length,count+1)
  assert.match(await dialog.innerText(),/Token 无效/);assert(!(await dialog.innerText()).includes(testToken))
  await model('grok-stray');count=mock.calls.length;await test('.provider-hint[role=status]')
  assert.equal(mock.calls.length,count+1);assert.equal(await dialog.locator('.success').count(),0)
  assert.match(await dialog.innerText(),/接口已连接，出牌测试未通过/);assert(!(await dialog.innerText()).includes(testToken))
  await check('纯数字模式').check();await test();assert(last().number);assert.equal(last().range,undefined)
  await check('纯数字模式').uncheck();await model('grok-4.7');await check('右家').check()
  await test();await click('保存',dialog);await click('返回大厅',dialog)
  console.log('✓ Grok 自定义中转、两种协议、格式协商、纯数字、授权错误、失败不误报、不泄露密钥和座位提示')
  await page.reload();await click('四川麻将');await click('开始对局',dialog)
  await page.waitForFunction(()=>document.querySelectorAll('.ready-tag').length===3);await click('推荐');await click('确认换牌')
  await page.locator('.missing-button').first().waitFor();await page.waitForFunction(()=>document.querySelectorAll('.ready-tag').length===3)
  await page.locator('.missing-button').first().click();await page.locator('.pos-1 .missing-tag').waitFor()
  assert.equal(await page.locator('.pos-1 .missing-tag').innerText(),'缺筒')
  assert.equal(await page.locator('.model-tag').count(),1)
  const games=mock.calls.filter(c=>c.game);assert.equal(games.length,2)
  for(const c of games){assert.equal(c.model,'grok-4.7');assert.equal(c.range.length,c.game.可选操作.length);assert.equal(c.game.牌桌.filter(s=>s.手牌).length,1)}
  await click('AI 供应商');await dialog.locator('.edit-provider').click();await check('纯数字模式').check();await click('保存',dialog);await click('返回牌桌',dialog)
  await click('大厅');await page.reload();await click('AI 供应商');await dialog.locator('.edit-provider').click();assert(await check('纯数字模式').isChecked());await click('关闭',dialog)
  await click('炸金花');await click('5 人桌',dialog);await click('开始对局',dialog);await click('确认换桌',dialog)
  await page.getByRole('button',{name:'看牌',exact:true}).waitFor()
  assert(mock.calls.some(c=>c.game?.人数===5&&c.game.你的座位===4&&c.number&&!c.range))
  assert(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes(testToken));assert.deepEqual(errors,[])
  console.log('✓ Grok 实际参与同时换牌、定缺和扑克 5 号位决策，采用最终答案并保留用户的兼容设置')
}catch(e){await capture('error');throw e}
finally{await browser.close();app.close();mock.api.close()}
