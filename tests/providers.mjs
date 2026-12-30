import {pick} from './pick.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {createServer} from 'node:http'
import {chromium} from 'playwright-core'
import {app} from '../scripts/server.mjs'
import {listen,testToken} from './mock.mjs'

// All model traffic stays on a temporary loopback port, including live games.
const calls=[],errors=[]
const upstream=createServer(async(req,res)=>{
  const path=req.url,headers=req.headers
  let raw=''
  for await(const chunk of req)raw+=chunk
  const send=data=>res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data))
  try{
    assert(!path.includes(testToken)&&!raw.includes(testToken))
    const bearer=headers.authorization==='Bearer '+testToken,apiKey=headers['x-api-key']===testToken
    const google=headers['x-goog-api-key']===testToken,azure=headers['api-key']===testToken
    const body=raw?JSON.parse(raw):null
    calls.push({path,method:req.method,bearer,apiKey,google,azure,body})
    assert(bearer||apiKey||google||azure)
    if(req.method==='GET'){
      assert.equal(path,'/api/v1/models')
      return send({data:[{id:'route/grok-4-fast',owned_by:'openai'},{id:'gateway-17',owned_by:'DeepSeek'},
        {id:'anthropic/claude-haiku-4-5'},{id:'route/grok-4-fast'},{id:testToken}]})
    }
    if(path.endsWith('/systemone')||path.endsWith('/decisions')){
      assert.deepEqual(body.questions.move.choices,['0','1','2']);assert(bearer)
      return send({answers:{move:{type:'choice',choice:'2'}}})
    }
    if(path.endsWith('/messages')){
      assert.equal(headers['anthropic-version'],'2023-06-01');assert.equal(body.max_tokens,1024)
      return send({content:[{type:'text',text:'{"choice":0}'}]})
    }
    if(path.endsWith(':generateContent')){
      assert(google);assert(body.contents[0].parts[0].text.includes('出牌接口测试'))
      return send({candidates:[{content:{parts:[{text:'1'}]}}]})
    }
    if(path.endsWith('/responses'))return send({output_text:'{"choice":2}'})
    assert(path.endsWith('/chat/completions')&&bearer)
    return send({choices:[{message:{content:'{"choice":0}'}}]})
  }catch(e){errors.push(e.message);res.writeHead(400).end()}
})
const relay=await listen(upstream),url=await listen(app),dir='.cache/providers'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1420,height:1040},reducedMotion:'reduce'})
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6500)
const dialog=page.getByRole('dialog')
const click=name=>page.getByRole('button',{name,exact:true}).click()
const preset=k=>page.locator(`[data-provider="${k}"]`)
const input=name=>dialog.getByLabel(name,{exact:true})
const urlField=dialog.getByLabel('API 地址'),token=input('API Token'),model=input('模型 ID')
const protocol=dialog.getByLabel('接口协议'),region=dialog.getByLabel('地区或套餐')
const brand=dialog.locator('.brand-choice strong'),path=dialog.locator('.format-preview code').first()
const name=dialog.getByLabel('供应商名称')
const capture=key=>page.screenshot({path:`${dir}/${key}.png`,animations:'disabled'})
const test=async()=>{
  const n=calls.length;await click('测试连接');await dialog.locator('.success,.error').first().waitFor()
  assert.deepEqual(errors,[]);assert.equal(await dialog.locator('.success').count(),1,await dialog.innerText())
  assert.equal(calls.length,n+1);return calls.at(-1)
}
const oneSeat=async seat=>{
  for(const label of ['右家','对家','左家'])await dialog.getByRole('checkbox',{name:label,exact:true}).setChecked(seat===label)
}
const scrollTop=async()=>{await dialog.locator('.modal-body').evaluate(el=>{el.scrollTop=0})}
async function fits(){
  const overflow=await dialog.evaluate(el=>[...el.querySelectorAll('.modal-body,.form-grid,.brand-choice,.provider-tools,.provider-bar,.preset-grid,.modal-footer')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className))
  assert.deepEqual(overflow,[])
}
try{
  await page.goto(url);assert.equal(await page.locator('.dice-entry').count(),0)
  await click('AI 供应商');await preset('xai').waitFor()
  assert.equal(await dialog.locator('button[data-provider]').count(),48)
  await dialog.locator('.catalog-section img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())))
  assert.equal(await dialog.locator('.non-game-api').count(),1)
  await capture('catalog');await fits()
  assert.deepEqual(await dialog.locator('.catalog-categories button').allTextContents(),['全部','厂商','本地','决策'])
  assert.doesNotMatch(await dialog.innerText(),/中转|OpenRouter|SiliconFlow|Vercel AI Gateway/)
  await click('厂商');assert.equal(await dialog.locator('button[data-provider]').count(),34)
  await click('本地');assert.equal(await dialog.locator('button[data-provider]').count(),9)
  await click('决策');assert.equal(await dialog.locator('button[data-provider]').count(),5);await click('全部')
  for(const [width,height] of [[320,568],[390,844],[844,390]]){
    await page.setViewportSize({width,height});await capture(`catalog-${width}`);await fits()
    await click('自定义供应商');await capture(`form-${width}`);await fits();await click('返回')
  }
  await page.setViewportSize({width:1366,height:900})
  const search=input('查找供应商')
  await search.fill('智谱');assert(await preset('zhipu').isVisible());assert(!(await preset('xai').isVisible()))
  await preset('zhipu').click();await pick(region,'Coding Plan');await pick(protocol,'responses')
  assert.equal(await urlField.inputValue(),'https://open.bigmodel.cn/api/v1');await click('返回')
  await search.fill('Grok');await preset('xai').click();assert.equal(await urlField.inputValue(),'https://api.x.ai/v1')
  await pick(protocol,'responses');assert.match(await path.textContent(),/api\.x\.ai\/v1\/responses$/)
  await click('返回');await search.fill('');await preset('vertex').click()
  await pick(region,'项目 · OAuth Token');await urlField.fill((await urlField.inputValue()).replace('{项目 ID}','my-project'))
  await pick(protocol,'anthropic');await model.fill('claude-sonnet-4');assert.match(await path.textContent(),/projects\/my-project\/locations\/global\/publishers\/anthropic\/models\/claude-sonnet-4:rawPredict$/)
  await click('返回');await preset('magpie').click();assert.equal(await urlField.inputValue(),'http://127.0.0.1:3425/v1')
  await pick(protocol,'gemini');assert.equal(await urlField.inputValue(),'http://127.0.0.1:3425/v1beta');await click('返回')
  console.log('✓ 目录图标、手机布局、搜索、套餐联动与 Vertex AI、xAI、Magpie 地址')
  await click('自定义供应商');await token.fill(testToken);await urlField.fill(relay+'/messages');await model.fill('claude-haiku-4-5')
  assert.equal(await protocol.getAttribute('value'),'anthropic');const both=await test();assert(both.bearer&&both.apiKey&&both.path==='/messages')
  await dialog.locator('summary').click();const auth=dialog.getByLabel('认证方式')
  await pick(auth,'x-api-key');const only=await test();assert(only.apiKey&&!only.bearer)
  await urlField.fill(relay+'/v1/responses');await pick(auth,'api-key');const res=await test();assert(res.azure&&res.body.input)
  await pick(auth,'auto');await urlField.fill(relay+'/v1beta/models/gemini-2.5-flash:generateContent')
  assert.equal(await model.inputValue(),'gemini-2.5-flash');assert.equal(await brand.innerText(),'Gemini');await test()
  for(const end of ['systemone','decisions']){
    await urlField.fill(relay+'/v1/'+end);await model.fill('demo-choice');const result=await test()
    assert.equal(result.path,'/v1/'+end);assert.equal(await dialog.locator('.model-picker button').count(),0)
    assert.equal(await dialog.getByLabel('纯数字模式').count(),0)
  }
  await urlField.fill('https://example.com/v1');assert.equal(await token.inputValue(),'');await click('返回')
  console.log('✓ 完整地址自动切换协议、认证头覆盖、双头和单头、切换域名清空 Token')
  const data=[['右家','route/grok-4-fast','xAI'],['对家','gateway-17','DeepSeek'],['左家','anthropic/claude-haiku-4-5','Claude']]
  const expected=[]
  for(const [i,[seat,id,company]] of data.entries()){
    if(i===0){
      await click('自定义供应商');await name.fill('仅本机可见');await urlField.fill(relay+'/api/v1/chat/completions/');await token.fill(testToken)
    }else{
      await dialog.locator('.copy-site').first().click();assert(await token.inputValue()===testToken);assert.equal(await model.inputValue(),'')
    }
    await click('获取模型');assert.equal(await pick(input('可用模型'),id),3)
    assert.equal(await brand.innerText(),company);await pick(input('模型厂商'),'gemini');assert.equal(await brand.innerText(),'Gemini')
    await pick(input('模型厂商'),'');assert.equal(await brand.innerText(),company)
    expected.push(await dialog.locator('.brand-choice img').getAttribute('src'))
    await oneSeat(seat);const request=await test();assert.equal(request.body.model,id);assert.equal(request.path,'/api/v1/chat/completions')
    await click('保存');await dialog.locator('.provider-item').first().waitFor()
  }
  await page.setViewportSize({width:320,height:640});await scrollTop();await capture('saved-320');await fits()
  await page.setViewportSize({width:1366,height:900});await dialog.getByText('返回大厅',{exact:true}).click();await page.reload();await page.locator('.friend img.model-mark').first().waitFor()
  assert.equal(new Set(expected).size,3)
  assert.deepEqual(await page.locator('.friend img.model-mark').evaluateAll(els=>els.map(x=>x.src)),expected)
  assert(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes(testToken))
  await click('四川麻将');await click('开始对局');await page.waitForFunction(()=>document.querySelectorAll('.ready-tag').length===3)
  for(const [i,[,id,company]] of data.entries()){
    const pos=page.locator('.profile.pos-'+(i+1));assert.equal(await pos.locator('img.model-mark').getAttribute('src'),expected[i])
    assert.equal(await pos.locator('.profile-name b').innerText(),company);assert.equal(await pos.locator('.model-tag').innerText(),id)
  }
  assert(!(await page.locator('body').innerText()).includes('仅本机可见'))
  assert.deepEqual(calls.slice(-3).map(x=>x.body.model).sort(),data.map(a=>a[1]).sort())
  await capture('contest');await click('推荐');await click('确认换牌');await page.locator('.missing-button').first().waitFor()
  await page.waitForFunction(()=>document.querySelectorAll('.ready-tag').length===3)
  await click('大厅');await click('德州扑克');await click('开始对局');await click('确认换桌');await page.locator('.poker-name').first().waitFor()
  assert.equal(await page.locator('img.model-mark').count(),3);assert(!(await page.locator('body').innerText()).includes('仅本机可见'))
  await capture('poker');assert.deepEqual(errors,[])
  console.log('✓ 同站三个模型、厂商元数据、头像重载、麻将同时决策与德州分座，桌面隐藏中转备注')
}catch(e){await capture('error');throw e}
finally{await browser.close();app.close();upstream.close()}
