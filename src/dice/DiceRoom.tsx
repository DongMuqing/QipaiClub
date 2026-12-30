import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Dices,Eye,EyeOff,Minus,Plus,X} from 'lucide-react'
import {clack} from '../store'
import {maxDice,minDice,rollDice,tally,validCount} from './roll'
import {useDiceMotion} from './Motion'
import {Cup,DiceStats,Pip,Tray} from './Tray'

export function DiceEntry({open}:{open:()=>void}){
  return <button className="dice-entry" aria-label="聚会骰盅" onClick={open}>
    <span className="entry-art"><Cup/><Pip value={4}/><Pip value={1}/></span>
    <span><b>聚会骰盅</b><small>持续摇动 2 秒 · 自动数点</small></span>
    <span className="entry-next"><ArrowRight size={20}/></span>
  </button>
}
export function DiceRoom({close,sound}:{close:()=>void;sound:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  const {settings,change,devices,feedback,motion,progress,motionButton,vibrationButton}=useDiceMotion(()=>{
    if(performance.now()>cooldown.current)roll()
  },()=>reveal(false),true)
  const {count,hidden}=settings
  const [input,enter]=useState(String(count)),[values,result]=useState<number[]>([])
  const [rolling,spin]=useState(false),[shown,reveal]=useState(false),[round,increment]=useState(0)
  const [shortMotion]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const timer=useRef(0),cooldown=useRef(0)
  const canRoll=validCount(Number(input))&&/^\d+$/.test(input)
  const visible=!rolling&&values.length>0&&(!hidden||shown)
  const {counts,total}=tally(visible?values:[])
  const displayCup=!values.length||(hidden&&!shown)
  useEffect(()=>{
    const el=dialog.current!;el.showModal()
    return ()=>{window.clearTimeout(timer.current);el.close()}
  },[])
  function reset(next:Partial<typeof settings>){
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
  function flip(){if(values.length&&hidden&&!rolling){reveal(!shown);feedback('reveal')}}
  const message=rolling?'摇骰中…':!values.length?(motion?'持续摇动 2 秒，或点击摇骰':'点下方按钮开始摇骰'):!visible?'点骰盅开盅查看':`${values.length} 颗 · 共 ${total} 点`
  return <dialog aria-label="聚会骰盅" ref={dialog} className="dice-room" onCancel={e=>{e.preventDefault();close()}}>
    <div className="dice-shell">
      <div className="dice-header"><button aria-label="关闭" className="dice-icon" onClick={close}><X/></button>
        <h2>聚会骰盅</h2>
        {vibrationButton(rolling)}
      </div>
      <div className="dice-content">
        <div className="dice-config">
          <div className="dice-modes">{[false,true].map(secret=><button key={String(secret)} disabled={rolling} aria-pressed={hidden===secret} onClick={()=>{if(hidden!==secret)reset({hidden:secret})}}>{secret?<EyeOff/>:<Eye/>}{secret?'盖盅摇骰':'公开摇骰'}</button>)}</div>
          <div className="dice-stepper"><div><b>骰子数量</b><small>{minDice}～{maxDice} 颗</small></div>
            <div className="dice-adjust"><button disabled={rolling||count===minDice} onClick={()=>reset({count:count-1})} aria-label="减少骰子"><Minus/></button>
              <input aria-label="骰子数量" type="text" inputMode="numeric" maxLength={3} aria-invalid={!canRoll} value={input} disabled={rolling} onFocus={e=>e.target.select()} onChange={e=>{
                const text=e.target.value
                if(!/^\d*$/.test(text))return
                enter(text);result([]);reveal(false)
                if(validCount(Number(text)))change({...settings,count:Number(text)})
              }} onBlur={()=>enter(String(count))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
              <button disabled={rolling||count===maxDice} onClick={()=>reset({count:count+1})} aria-label="增加骰子"><Plus/></button>
            </div>
          </div>
          <div className="dice-presets">{[1,3,5,6,10,20,maxDice].map(n=><button key={n} aria-pressed={n===Number(input)} disabled={rolling} onClick={()=>{if(n!==count)reset({count:n})}}>{n} 颗</button>)}</div>
        </div>
        <Tray heading={round?`第 ${round} 次`:'准备就绪'} message={canRoll?message:`请填写 1～${maxDice} 的整数`}
          values={displayCup?undefined:values} rolling={rolling} shortMotion={shortMotion} progress={progress}
          cupLabel={values.length?'点击骰盅开盅':'摇骰子'} onCup={values.length?flip:roll} disabled={!canRoll} demo={!values.length&&!hidden}/>
        <DiceStats counts={visible?counts:undefined}/>
        <div className="dice-controls">
          <div className="dice-buttons">
            {hidden&&values.length>0&&<button className="reveal-btn" disabled={rolling} onClick={flip}>{shown?<EyeOff/>:<Eye/>}{shown?'盖上':'开盅'}</button>}
            <button className="roll-btn" disabled={rolling||!canRoll} onClick={roll}><Dices/>{rolling?'摇骰中…':values.length?'再摇一次':'摇一摇'}</button>
          </div>
          <div className="dice-end">{motionButton(rolling)}
            <span>{motion?'连续摇动 2 秒':!devices.vibrator?'设备不支持振动':hidden?'开盅后显示点数':'摇完自动亮点'}</span></div>
        </div>
      </div>
    </div>
  </dialog>
}
