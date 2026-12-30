import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
const dir='.cache/seat-layout'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1280,height:860},reducedMotion:'reduce'})
p.setDefaultTimeout(6000)
const failures=[]
p.on('pageerror',e=>failures.push('JS '+e.message))
const button=(name)=>p.getByRole('button',{name,exact:true})
const sizes=[[1440,900],[1920,1080],[1280,720],[1280,880],[1024,768],[810,810],[768,1024],[600,800],[430,932],[390,844],[384,738],[375,667],[360,640],[320,568],[900,540],[844,390],[780,360],[667,375],[568,320],[955,650]]
const resize=async(width,height)=>{
  await p.setViewportSize({width,height})
  await p.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h&&Math.abs(document.querySelector('.app')?.clientHeight-h)<1,[width,height])
  await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok)))))
  await p.waitForTimeout(80)
}
try{
  for(const [game,count] of [['德州扑克',9],['炸金花',8],['德州扑克',2],['炸金花',3],['德州扑克',4],['炸金花',5],['德州扑克',6],['炸金花',7]]){
    await p.setViewportSize({width:1280,height:860});await p.goto(pathToFileURL('dist/full/index.html').href)
    await p.evaluate(()=>{localStorage.clear();localStorage.setItem('cm.v1.preferences',JSON.stringify({speed:600000,name:'玩家长名字测试',sound:false}))})
    await p.reload();await button(game).click();await button(count+' 人桌').click();await button('开始对局').click();await p.locator('.poker-felt').waitFor()
    assert.equal(await p.locator('.poker-seat').count(),count)
    for(const [w,h] of sizes){
      await resize(w,h)
      const issues=await p.evaluate(()=>{
        const rect=s=>document.querySelector(s)?.getBoundingClientRect()
        const seats=[...document.querySelectorAll('.poker-seat')]
        const hit=(a,b)=>a&&b&&a.top<b.bottom-1&&a.left<b.right-1&&a.bottom>b.top+1&&a.right>b.left+1
        const out=[]
        const fields=['.poker-name','.card-row','.seat-action']
        for(const [i,seat] of seats.entries()){
          for(const f of fields){
            const r=seat.querySelector(f)?.getBoundingClientRect();if(!r?.height)continue
            if(r.x<-1||r.right>innerWidth+1||r.bottom>innerHeight||r.top<0)out.push(i+' '+f+' off')
            for(const panel of ['.poker-top','.pot-sum','.community','.chips-center','.desk-note','.poker-message','.poker-bar'])if(hit(r,rect(panel)))out.push(i+' '+f+' '+panel)
            for(const [j,other] of seats.entries())if(j>i&&fields.some(g=>hit(r,other.querySelector(g)?.getBoundingClientRect())))out.push(i+' '+f+' vs '+j)
          }
        }
        if(rect('.poker-top button:last-child').right>innerWidth)out.push('poker header')
        return out
      })
      const key=`${count}-${w}x${h}`
      if(issues.length){console.log(key,issues.join(', '));failures.push([key,issues])}
      if(issues.length&&process.env.SHOTS||[1440,1280,390,844,320].includes(w)&&count>4)await p.screenshot({path:`${dir}/${key}.png`})
    }
    console.log(`✓ ${count} 人桌尺寸采样完成`)
  }
  assert.equal(failures.length,0);console.log('✓ 2–9 人桌共 '+8*sizes.length+' 个窗口检查')
}finally{await browser.close()}
