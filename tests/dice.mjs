import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'

const dir='.cache/dice'
await mkdir(dir,{recursive:true})
const html=await readFile('dist/index.html','utf8')
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true})
page.setDefaultTimeout(6000)
page.on('pageerror',e=>errors.push(e.message))
await page.route('https://mahjong.localhost/**',r=>r.fulfill({body:html,contentType:'text/html'}))
await page.addInitScript(()=>{
  window.events=[]
  window.hardware={motion:true,vibrator:true}
  window.ChuanmaAndroid={postMessage(raw){
    const data=JSON.parse(raw)
    if(data.action.startsWith('dice'))window.events.push(data)
    const result=data.action==='diceMotion'?JSON.stringify(window.hardware):'ok'
    queueMicrotask(()=>window.onNativeResult?.({id:data.id,result}))
  }}
})
const button=name=>page.getByRole('button',{name,exact:true})
const press=name=>button(name).click()
const counts=()=>page.locator('.dice-stats strong').allTextContents()
const feedback=()=>page.evaluate(()=>window.events.filter(x=>x.action==='diceFeedback').map(x=>x.phase))
const shot=name=>page.screenshot({path:`${dir}/${name}.png`})
const message=page.locator('.tray-message'),input=page.getByLabel('骰子数量',{exact:true})
const hidden=async()=>{
  assert.deepEqual(await counts(),Array(6).fill('–'))
  assert.equal(await page.locator('.dice-scene').count(),0)
  assert.doesNotMatch(await message.innerText(),/共 \d+ 点/)
  assert.equal(await page.locator('.dice-stats [aria-label$="待揭晓"]').count(),6)
}
async function checkResult(n){
  await message.filter({hasText:new RegExp(`^${n} 颗.*共 \\d+ 点$|各点数已汇总`)}).waitFor()
  const groups=(await counts()).map(Number)
  assert.equal(groups.reduce((a,b)=>a+b),n)
  const sum=groups.reduce((a,b,i)=>a+b*(i+1),0)
  if(await page.locator('.dice-summary').count()){
    assert.deepEqual(await page.locator('.dice-summary b').allTextContents(),[String(n),String(sum)])
    assert.equal(await page.locator('.dice-scene').count(),0);return
  }
  assert.equal(await message.innerText(),`${n} 颗 · 共 ${sum} 点`)
  assert(await page.locator('.dice-scene').evaluate(canvas=>{
    const {width,height}=canvas,ctx=canvas.getContext('2d')
    const pixels=ctx.getImageData(0,0,width,height).data
    return width>300&&height>115&&pixels.some((x,i)=>i%4===3&&x===255)
  }))
}
try{
  await page.goto('https://mahjong.localhost/')
  await press('聚会骰盅');await button('摇一摇').waitFor()
  assert.equal(await input.inputValue(),'5')
  await shot('ready');await hidden()
  for(const invalid of ['0','00','100','999','']){
    await input.fill(invalid);assert(await button('摇一摇').isDisabled());await input.blur();assert.equal(await input.inputValue(),'5')
  }
  await press('1 颗');assert(await button('减少骰子').isDisabled())
  await page.evaluate(()=>window.onDiceProgress(1500));await page.getByRole('progressbar').waitFor();await shot('progress')
  await page.evaluate(()=>window.onDiceProgress(0));await hidden();assert.equal(await page.getByRole('progressbar').count(),0)
  await page.evaluate(()=>{window.onDiceShake();window.onDiceShake();document.querySelector('.roll-btn').click()})
  assert(await page.locator('.roll-btn').isDisabled());assert(await input.isDisabled())
  await page.waitForTimeout(180);await shot('spin')
  const before=await page.locator('canvas.dice-scene').evaluate(c=>c.toDataURL())
  await page.waitForTimeout(130);assert(before!==await page.locator('canvas.dice-scene').evaluate(c=>c.toDataURL()))
  await checkResult(1);assert.deepEqual(await feedback(),['roll','settle']);await shot('single')
  console.log('✓ 滚动动画、重复触发保护、触觉事件、无效数量及单颗骰子')
  await page.emulateMedia({reducedMotion:'reduce'})
  await press('关闭');await press('聚会骰盅')
  for(const [width,height] of [[320,568],[360,640],[384,780],[390,844],[568,320],[844,390],[740,340],[768,1024]]){
    await page.setViewportSize({width,height})
    await input.fill('20');await input.press('Enter');assert(await button('增加骰子').isEnabled())
    await page.locator('.roll-btn').click();await checkResult(20);await shot(`${width}x${height}`)
    await input.fill('99');await input.press('Enter');assert(await button('增加骰子').isDisabled())
    await page.locator('.roll-btn').click();await checkResult(99);await shot(`99-${width}x${height}`)
    const geometry=await page.locator('.dice-room').evaluate(room=>{
      const visible=[...room.querySelectorAll('button:not([hidden]),.dice-stage,.dice-stats')].filter(b=>b.offsetHeight)
      return {excess:[room.scrollWidth-room.clientWidth,room.scrollHeight-room.clientHeight],clipped:visible.filter(b=>{
        const r=b.getBoundingClientRect();return r.left<0||r.right>innerWidth+1||r.bottom>innerHeight+1||r.top<0
      }).map(b=>b.className||b.innerText)}
    })
    assert.deepEqual(geometry,{excess:[0,0],clipped:[]},`${width}×${height} ${JSON.stringify(geometry)}`)
  }
  const last=await counts();await page.locator('.dice-scene').waitFor()
  await page.setViewportSize({width:320,height:568});await page.locator('.dice-summary').waitFor();assert.deepEqual(last,await counts())
  await page.setViewportSize({width:768,height:1024});await page.locator('.dice-scene').waitFor();assert.deepEqual(last,await counts())
  console.log('✓ 20、99 颗骰子在 8 种横屏、竖屏及小屏尺寸下的统计、可操作范围、缩放时不重摇')
  await page.setViewportSize({width:390,height:844});await press('盖盅摇骰');await press('5 颗');await press('摇一摇')
  await message.filter({hasText:'点骰盅开盅查看'}).waitFor();await hidden()
  await page.locator('.reveal-btn').click();await checkResult(5);const previous=await counts()
  await press('盖上');await hidden();await page.locator('.cup-button').click();assert.deepEqual(previous,await counts())
  await page.evaluate(()=>window.onDicePause());await hidden();await press('开盅');assert.deepEqual(previous,await counts())
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden
  });await hidden()
  await press('振动反馈');await press('摇动手机');const old=await feedback()
  await page.evaluate(()=>window.onDiceShake());await page.waitForTimeout(350);await hidden();assert.deepEqual(old,await feedback())
  await press('再摇一次');await message.filter({hasText:'点骰盅开盅查看'}).waitFor();assert.deepEqual(old,await feedback())
  await press('关闭');assert(await page.evaluate(()=>!window.onDiceShake&&!window.onDicePause&&window.events.at(-1).enabled===false))
  await page.evaluate(()=>{window.hardware={motion:false,vibrator:false}});await press('聚会骰盅');await hidden()
  assert.equal(await input.inputValue(),'5');assert(await button('摇动手机').isDisabled());assert(await button('振动反馈').isDisabled())
  await press('公开摇骰');await press('6 颗');await press('摇一摇');await checkResult(6);await press('关闭')
  await page.evaluate(()=>{window.hardware={motion:true,vibrator:true}});await press('聚会骰盅')
  assert.equal(await button('振动反馈').getAttribute('aria-pressed'),'false');assert.equal(await button('摇动手机').getAttribute('aria-pressed'),'false')
  await press('摇动手机');await press('振动反馈');await press('摇一摇');await press('关闭');await page.waitForTimeout(360)
  assert(await page.evaluate(()=>!window.onDiceShake&&window.events.at(-1).enabled===false))
  assert.deepEqual(errors,[])
  console.log('✓ 盖盅保密、重复开盅、后台遮盖、设置恢复、无硬件可点击及退出清理')
}catch(e){await shot('error');throw e}
finally{await browser.close()}
