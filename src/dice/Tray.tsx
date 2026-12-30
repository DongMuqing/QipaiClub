import {useLayoutEffect,useRef,useState} from 'react'
import {DiceScene,canShowDice} from './Scene'
import {spots,faces,tally} from './roll'
import './dice.css'

export function Pip({value}:{value:number}){
  return <i aria-hidden="true" className={'dice-pip pip-'+value}>{spots[value-1].map(x=><span key={x} style={{gridArea:`${Math.floor(x/3)+1} / ${x%3+1}`}}/>)}</i>
}
export function Cup(){
  return <div className="jade-cup" aria-hidden="true"><div className="cup-body"><b>◆</b><i/><span>聚</span></div><div className="cup-cap"/><div className="cup-foot"/></div>
}
export function DiceStats({counts}:{counts?:readonly number[]}){
  return <div className="dice-stats" aria-label="各点数数量">
    {faces.map(value=><div key={value} aria-label={counts?`${value} 点 ${counts[value-1]} 颗`:`${value} 点待揭晓`} className={counts?.[value-1]?'hit':''}>
      <Pip value={value}/><strong>{counts?counts[value-1]:'–'}</strong>
    </div>)}
  </div>
}
interface TrayProps {
  heading:string;message:string;values?:readonly number[];progress:number;rolling:boolean;shortMotion:boolean
  cupLabel:string;onCup:()=>void;disabled?:boolean;demo?:boolean
}
export function Tray({heading,message,values,progress,rolling,shortMotion,cupLabel,onCup,disabled,demo}:TrayProps){
  const space=useRef<HTMLDivElement>(null)
  const [compact,resize]=useState(true)
  const n=values?.length||0
  useLayoutEffect(()=>{
    if(!n)return
    const el=space.current!
    const measure=()=>resize(!canShowDice(n,el.clientWidth,el.clientHeight))
    const observer=new ResizeObserver(measure)
    measure();observer.observe(el)
    return ()=>observer.disconnect()
  },[n])
  const summary=values&&compact&&!rolling
  return <div className="dice-stage">
    <div className="tray-heading"><i/> {heading} <i/></div>
    <div className="tray-space" ref={space}>
      {!values||compact&&rolling?<button className={'cup-button'+(rolling?' tumbling':'')} aria-label={cupLabel} disabled={rolling||disabled} onClick={onCup}>
        <Cup/>{demo&&<span className="cup-demo"><Pip value={4}/><Pip value={1}/></span>}
      </button>:compact?<div className="dice-summary"><div><b>{n}</b>颗骰子</div><i/><div><b>{tally(values).total}</b>总点数</div></div>:<DiceScene values={values} rolling={rolling&&!shortMotion}/>}
    </div>
    {progress>0?<div className="tray-progress"><progress aria-label="摇动进度" value={progress} max={2000}/><span>{(Math.floor(progress/100)/10).toFixed(1)} / 2 秒</span></div>:
      <output aria-live="polite" className="tray-message">{summary?'各点数已汇总':message}</output>}
  </div>
}
