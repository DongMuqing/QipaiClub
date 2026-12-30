import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {editions} from '../scripts/editions.mjs'

const browser=await chromium.launch({channel:'chrome',headless:true})
const dir='.cache/art'
await mkdir(dir,{recursive:true})
try{
  for(const ed of editions){
    const page=await browser.newPage({viewport:{width:1280,height:830},reducedMotion:'reduce'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    page.setDefaultTimeout(6000)
    const button=name=>page.getByRole('button',{name,exact:true})
    const click=name=>button(name).click()
    const shoot=key=>page.screenshot({path:`${dir}/${ed.key}-${key}.png`})
    const pick=page.locator('input[type=file]')
    const file=async (type)=>{
      const sample=await page.evaluate(type=>{
        const c=document.createElement('canvas');c.width=1200;c.height=600
        const g=c.getContext('2d');g.fillStyle='teal';g.fillRect(0,0,600,600);g.fillStyle='#f8cd81';g.fillRect(600,0,600,600)
        return c.toDataURL('image/'+type).split(',')[1]
      },type)
      return {name:`sample.${type}`,mimeType:'image/'+type,buffer:Buffer.from(sample,'base64')}
    }
    await page.goto(pathToFileURL(ed.html).href);await click('更换外观')
    assert.equal(await page.locator('.art-faces button').count(),9)
    assert.equal(await page.locator('.art-covers button').count(),ed.full?4:2)
    await shoot('catalog')
    for(const [width,height] of [[320,568],[390,844],[844,390],[1024,768]]){
      await page.setViewportSize({width,height});await shoot('catalog-'+width)
      const good=await page.evaluate(()=>[...document.querySelectorAll('.art-catalog,.modal-body,.modal-footer')].every(n=>n.scrollWidth<=n.clientWidth+1))
      assert(good,'外观面板横向溢出 '+width)
    }
    await click('夜翎头像');await click('设为我的头像')
    await pick.setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('invalid')})
    await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/只支持/)
    const replace=async type=>{
      await pick.setInputFiles(await file(type));await button('使用图片').waitFor()
      await page.getByLabel('缩放',{exact:true}).fill('1.5');await page.getByLabel('左右',{exact:true}).fill('100')
      await click('使用图片');await button('恢复此图').waitFor()
    }
    await replace('jpeg');await click('大厅背景图片');await replace('png')
    await click('四川麻将图片');await replace('webp');await click('保存外观')
    const custom=async()=>{
      await page.locator('.window-art img').waitFor();await page.locator('.cover-image').waitFor()
      const face=page.locator('.friend').first().locator('img.user-picture');await face.waitFor()
      assert(await face.evaluate(img=>img.src.startsWith('data:image/')&&img.naturalWidth===384&&img.naturalHeight===384))
    }
    await custom();await page.reload();await custom()
    await click('更换外观');await click('全部恢复');await click('取消');await custom()
    if(ed.full)await click('四川麻将')
    await click('开始对局');await page.locator('.pos-0 .user-picture').waitFor();await click('大厅')
    await click('更换外观');await click('全部恢复');await click('保存外观')
    await page.locator('.window-art svg').waitFor();await page.reload();await page.locator('.friend-list').waitFor()
    assert.equal(await page.locator('.user-picture,.cover-image,.window-art img').count(),0)
    assert.deepEqual(errors,[]);console.log(`✓ ${ed.label} · 九个头像、背景和封面、JPG/PNG/WebP、裁剪、取消、持久化、上桌、恢复，全程无外部请求`)
    await page.close()
  }
} finally{await browser.close()}
