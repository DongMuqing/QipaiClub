import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Check,Dices,Eye,EyeOff,Home,UsersRound} from 'lucide-react'
import {android} from '../ai/providers'
import {Portrait} from '../art/Portraits'
import type {Command,View} from '../lan/core'
import {clack} from '../store'
import {ReactionBadge} from '../ui/Reactions'
import {useDiceMotion} from './Motion'
import {DiceStats,Pip,Tray} from './Tray'
import {faces,tally} from './roll'
import './room.css'

interface Props {view:View;send:(c:Command)=>void;busy:boolean;sound:boolean;back:()=>void}

function Player({view:v,seat}:{view:View;seat:number}){
  const {portrait,name}=v.lineup[seat]
  return <span className="cup-player">
    <span><Portrait seat={portrait}/><ReactionBadge seat={(seat+v.setup.count-v.self)%v.setup.count} name={name}/></span>
    <b title={name}>{name}</b>{v.self===seat&&<em>我</em>}
  </span>
}

function MyCup({view:v,send,busy,sound}:Props){
  const {mine,players}=v.dice!
  const [peek,setPeek]=useState(false),[rolling,animate]=useState(false)
  const timer=useRef(0)
  const [shortMotion]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const {feedback,motion,progress,motionButton,vibrationButton}=useDiceMotion(roll,()=>setPeek(false),rolling||!mine&&!busy)
  useEffect(()=>()=>window.clearTimeout(timer.current),[])
  const rolled=players.filter(p=>p.rolled).length
  const stats=peek&&mine?tally(mine):undefined
  function roll(){
    if(mine||busy||timer.current||document.hidden)return
    animate(true);feedback('roll');if(sound)clack('deal')
    send({op:'rollDice',round:v.round})
    timer.current=window.setTimeout(()=>{
      timer.current=0;animate(false);feedback('settle');if(sound&&!document.hidden)clack('discard')
    },shortMotion?240:870)
  }
  function flip(){setPeek(!peek);feedback('reveal')}
  const hint=rolling?'摇骰中…':stats?`${mine!.length} 颗 · 共 ${stats.total} 点`:mine?'已盖盅，点击查看自己的点数':motion?'持续摇动 2 秒，或点击摇骰':'点骰盅或按钮摇骰'
  return <div className="cup-play">
    <div className="cup-private">
      <Tray heading={`我的骰盅 · ${v.setup.diceCount} 颗`} message={hint} values={peek?mine:undefined} progress={progress}
        rolling={rolling} shortMotion={shortMotion} cupLabel={mine?'点击骰盅看自己的点数':'点击骰盅摇骰'} onCup={mine?flip:roll} disabled={busy}/>
      <DiceStats counts={stats?.counts}/>
    </div>
    <div className="cup-actions">
      <div className="dice-buttons">
        {mine&&!rolling?<button className="reveal-btn" onClick={flip}>{peek?<EyeOff/>:<Eye/>}{peek?'盖上':'看我的'}</button>:
          <button className="roll-btn" disabled={busy||rolling} onClick={roll}><Dices/>{rolling?'摇骰中…':'摇一摇'}</button>}
        <button className="open-all" disabled={busy} onClick={()=>send({op:'revealDice',round:v.round})}><UsersRound/>全桌开盅</button>
      </div>
      <p className="cup-rule">任何人都能开盅，未摇的自动补摇。</p>
      {android&&<div className="dice-end">{motionButton(rolling)}<span>{mine?'本局已摇':motion?'连续摇动 2 秒':'点击按钮摇骰'}</span>{vibrationButton(rolling)}</div>}
    </div>
    <section className="cup-roster">
      <h3>同桌玩家 <span aria-live="polite">已摇 {rolled} / {players.length}</span></h3>
      <div>{players.map(({seat,rolled})=>{
        const m=v.members[seat]
        return <div key={seat} className={rolled?'has-rolled':''}>
          <Player view={v} seat={seat}/><small>{m.empty?'已离开':!m.online?'离线':rolled?<><Check size={13}/>已摇</>:'待摇'}</small>
        </div>
      })}</div>
    </section>
  </div>
}

function SharedResult({view:v,send,busy,back}:Props){
  const {players,result}=v.dice!,{openedBy,counts,total}=result!
  const n=players.length*v.setup.diceCount!
  return <div className="cup-result">
    <div className="cup-banner" role="status">
      <span>{v.lineup[openedBy].name} 开盅</span>
      <b>{players.length} 人 · {n} 颗 · 共 {total} 点</b>
      <DiceStats counts={counts}/>
    </div>
    <table aria-label="各家点数" className="cup-breakdown">
      <thead><tr><th scope="col">玩家</th>{faces.map(face=><th scope="col" key={face} aria-label={face+' 点'}><Pip value={face}/></th>)}<th scope="col">总点</th></tr></thead>
      <tbody>{players.map(({seat,stats,rolled})=><tr key={seat} className={seat===v.self?'own-cup':''}>
        <th scope="row"><Player view={v} seat={seat}/>{!rolled&&<small>自动补摇</small>}</th>
        {stats!.counts.map((count,i)=><td key={i} className={!count?'no-hit':''}>{count}</td>)}<td>{stats!.total}</td>
      </tr>)}</tbody>
      <tfoot><tr><th scope="row">全桌合计</th>{counts.map((count,i)=><td key={i}>{count}</td>)}<td>{total}</td></tr></tfoot>
    </table>
    <div className="cup-next">
      {v.between?v.self===0?<button className="btn gold" disabled={busy} onClick={()=>send({op:'next',round:v.round})}>开始下一局<ArrowRight/></button>:<span>等待房主开始下一局</span>:
        <><span>本场已结束</span><button className="btn gold" onClick={back}><Home/>返回房间</button></>}
    </div>
  </div>
}
export function RoomDice(props:Props){
  const {view:v}=props
  const opened=!!v.dice!.result
  return <main className="room-dice" key={v.round+'-'+opened}>
    <section className={'cup-panel lan-card'+(opened?' opened':'')}>
      <div className="cup-title"><h2><Dices size={22}/>{opened?'全桌汇总':'摇骰子'}</h2><span>第 {v.hand} / {v.setup.rounds} 局</span></div>
      {opened?<SharedResult {...props}/>:<MyCup {...props}/>}
    </section>
  </main>
}
