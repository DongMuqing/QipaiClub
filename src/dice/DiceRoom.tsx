import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Dices,Eye,EyeOff,Minus,Plus,Smartphone,Vibrate,VibrateOff,X} from 'lucide-react'
import {nativeRequest} from '../ai/providers'
import {clack,read,save} from '../store'
import {DiceScene} from './Scene'
import {faces,maxDice,minDice,rollDice,spots,tally,validCount} from './roll'
import './dice.css'

function Pip({value}:{value:number}){
  return <i aria-hidden="true" className={'dice-pip pip-'+value}>{spots[value-1].map(x=><span key={x} style={{gridArea:`${Math.floor(x/3)+1} / ${x%3+1}`}}/>)}</i>
}
function Cup(){
  return <div className="jade-cup" aria-hidden="true"><div className="cup-body"><b>◆</b><i/><span>聚</span></div><div className="cup-cap"/><div className="cup-foot"/></div>
}
export function DiceEntry({open}:{open:()=>void}){
  return <button className="dice-entry" aria-label="聚会骰盅" onClick={open}>
    <span className="entry-art"><Cup/><Pip value={4}/><Pip value={1}/></span>
    <span><b>聚会骰盅</b><small>摇动手机 · 自动数点</small></span>
    <span className="entry-next"><ArrowRight size={20}/></span>
  </button>
}
interface Settings{count:number;hidden:boolean;vibrate:boolean;shake:boolean}
const defaultDice:Settings={count:5,hidden:false,vibrate:true,shake:true}
function preferences(){
  const data=read<Settings>('dice',()=>defaultDice)
  return {...defaultDice,...data,count:validCount(data?.count)?data.count:5}
}
export function DiceRoom({close,sound}:{close:()=>void;sound:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [settings,change]=useState(preferences)
  const {count,hidden,vibrate,shake}=settings
  const [devices,setDevices]=useState({motion:true,vibrator:true})
  const [input,enter]=useState(String(count)),[values,result]=useState<number[]>([])
  const [rolling,spin]=useState(false),[shown,reveal]=useState(false),[round,increment]=useState(0)
  const [shortMotion]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const timer=useRef(0),cooldown=useRef(0)
  const canRoll=validCount(Number(input))&&/^\d+$/.test(input)
  const visible=!rolling&&values.length>0&&(!hidden||shown)
  const {counts,total}=tally(visible?values:[])
  const displayCup=!values.length||(hidden&&!shown)
  const feedback=(phase:string)=>{if(vibrate&&devices.vibrator)void nativeRequest('diceFeedback',{phase}).catch(()=>{})}
  useEffect(()=>{
    const el=dialog.current!;el.showModal()
    window.onDicePause=()=>reveal(false)
    const hide=()=>{if(document.hidden)reveal(false)}
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      window.clearTimeout(timer.current);delete window.onDiceShake;delete window.onDicePause
      document.removeEventListener('visibilitychange',hide)
      void nativeRequest('diceMotion',{enabled:false}).catch(()=>{});el.close()
    }
  },[])
  useEffect(()=>{save('dice',settings)},[settings])
  useEffect(()=>{
    let removed=false
    void nativeRequest('diceMotion',{enabled:shake}).then(s=>{if(!removed)setDevices(JSON.parse(s))}).catch(()=>{if(!removed)setDevices({motion:false,vibrator:false})})
    return ()=>{removed=true}
  },[shake])
  function reset(next:Partial<Settings>){
    if(timer.current)return
    change({...settings,...next});result([]);reveal(false)
    if(next.count)enter(String(next.count))
  }
  function roll(){
    if(timer.current||!canRoll||document.hidden)return
    const n=Number(input)
    if(n!==count)change({...settings,count:n})
    enter(String(n));reveal(false);spin(true);result(rollDice(n));increment(v=>v+1)
    cooldown.current=performance.now()+1200
    feedback('roll');if(sound)clack('deal')
    timer.current=window.setTimeout(()=>{
      timer.current=0;spin(false);feedback('settle');if(sound&&!document.hidden)clack('discard')
    },shortMotion?240:870)
  }
  useEffect(()=>{
    window.onDiceShake=()=>{if(shake&&performance.now()>cooldown.current&&document.activeElement?.tagName!=='INPUT')roll()}
    return ()=>{delete window.onDiceShake}
  })
  function flip(){if(values.length&&hidden&&!rolling){reveal(!shown);feedback('reveal')}}
  const message=rolling?'摇骰中…':!values.length?(shake&&devices.motion?'摇动手机，或点下方按钮':'点下方按钮开始摇骰'):!visible?'点骰盅开盅查看':`${values.length} 颗 · 共 ${total} 点`
  return <dialog aria-label="聚会骰盅" ref={dialog} className="dice-room" onCancel={e=>{e.preventDefault();close()}}>
    <div className="dice-shell">
      <div className="dice-header"><button aria-label="关闭" className="dice-icon" onClick={close}><X/></button>
        <h2>聚会骰盅</h2>
        <button className="dice-icon" aria-label="振动反馈" aria-pressed={vibrate&&devices.vibrator} disabled={!devices.vibrator||rolling} onClick={()=>{
          change({...settings,vibrate:!vibrate});void nativeRequest('diceFeedback',{phase:vibrate?'stop':'reveal'}).catch(()=>{})
        }}>{vibrate&&devices.vibrator?<Vibrate/>:<VibrateOff/>}</button>
      </div>
      <div className="dice-content">
        <div className="dice-config">
          <div className="dice-modes">{[false,true].map(secret=><button key={String(secret)} disabled={rolling} aria-pressed={hidden===secret} onClick={()=>{if(hidden!==secret)reset({hidden:secret})}}>{secret?<EyeOff/>:<Eye/>}{secret?'盖盅摇骰':'公开摇骰'}</button>)}</div>
          <div className="dice-stepper"><div><b>骰子数量</b><small>{minDice}～{maxDice} 颗</small></div>
            <div className="dice-adjust"><button disabled={rolling||count===minDice} onClick={()=>reset({count:count-1})} aria-label="减少骰子"><Minus/></button>
              <input aria-label="骰子数量" type="text" inputMode="numeric" maxLength={2} aria-invalid={!canRoll} value={input} disabled={rolling} onFocus={e=>e.target.select()} onChange={e=>{
                const text=e.target.value
                if(!/^\d*$/.test(text))return
                enter(text);result([]);reveal(false)
                if(validCount(Number(text)))change({...settings,count:Number(text)})
              }} onBlur={()=>enter(String(count))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
              <button disabled={rolling||count===maxDice} onClick={()=>reset({count:count+1})} aria-label="增加骰子"><Plus/></button>
            </div>
          </div>
          <div className="dice-presets">{[1,3,5,6,10,20].map(n=><button key={n} aria-pressed={n===Number(input)} disabled={rolling} onClick={()=>{if(n!==count)reset({count:n})}}>{n} 颗</button>)}</div>
        </div>
        <div className="dice-stage">
          <div className="tray-heading"><i/> {round?`第 ${round} 次`:'准备就绪'} <i/></div>
          <div className="tray-space">
            {displayCup?<button className={'cup-button'+(rolling?' tumbling':'')} aria-label={values.length?'点击骰盅开盅':'摇骰子'} disabled={rolling||!canRoll} onClick={values.length?flip:roll}>
              <Cup/>{!values.length&&!hidden&&<span className="cup-demo"><Pip value={4}/><Pip value={1}/></span>}
            </button>:<DiceScene values={values} rolling={rolling&&!shortMotion}/>}
          </div>
          <output aria-live="polite" className="tray-message">{canRoll?message:'请填写 1～20 的整数'}</output>
        </div>
        <div className="dice-stats" aria-label="各点数数量">
          {faces.map(value=><div key={value} aria-label={visible?`${value} 点 ${counts[value-1]} 颗`:`${value} 点待揭晓`} className={counts[value-1]?'hit':''}>
            <Pip value={value}/><strong>{visible?counts[value-1]:'–'}</strong>
          </div>)}
        </div>
        <div className="dice-controls">
          <div className="dice-buttons">
            {hidden&&values.length>0&&<button className="reveal-btn" disabled={rolling} onClick={flip}>{shown?<EyeOff/>:<Eye/>}{shown?'盖上':'开盅'}</button>}
            <button className="roll-btn" disabled={rolling||!canRoll} onClick={roll}><Dices/>{rolling?'摇骰中…':values.length?'再摇一次':'摇一摇'}</button>
          </div>
          <div className="dice-end"><button disabled={!devices.motion||rolling} aria-pressed={shake&&devices.motion} aria-label="摇动手机" onClick={()=>change({...settings,shake:!shake})}>
            <Smartphone size={15}/>{devices.motion?'摇动手机':'仅支持点击'}<i/></button>
            <span>{!devices.vibrator?'设备不支持振动':hidden?'开盅后显示点数':'摇完自动亮点'}</span></div>
        </div>
      </div>
    </div>
  </dialog>
}
