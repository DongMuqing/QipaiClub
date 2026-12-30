import { useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, BookOpen, Bot, Check, Eye, History, Pause, Play, RotateCcw, Spade, Trophy } from 'lucide-react'
import { Portrait } from '../art/Portraits'
import { ReactionBadge } from '../ui/Reactions'
import { namesBySeat, type Identity } from '../ai/providers'

import { Change, Coin, Modal, Row, Segmented, type Panel } from '../ui/Controls'
import {BaseRow,NumberBox} from '../ui/Stakes'
import {stakeError} from '../game/stakes'
import {startingBeans} from '../lobby/session'
import { cardName, holdem, ranks, suitOf, suits, texasRanks, threeCard, threeRanks, type Card } from './cards'
import { actions, bigBlindOf, blinds, cost, invested, limits, pokerNames, raiseLimits, seatIds, streets, type Action, type Poker, type PokerKind } from './engine'
import { describe } from './bot'
import './table.css'
export { newPoker, pokerStep } from './engine'
export { pokerBot, remotePoker, leavePoker } from './bot'

type Open=(v:Panel)=>void
type Close={close:()=>void}
type Props={network?:boolean;p:Poker;ids:Identity[];open:Open;rounds?:number}
const fmt=(n:number)=>n.toLocaleString('en-US')
function Face({card,hidden=false,best=false}:{card:Card;hidden?:boolean;best?:boolean}){
  if(hidden)return <span role="img" aria-label="暗牌" className="playing-card covered"><i>◆</i></span>
  const symbol=suits[suitOf(card)],name=ranks[card%13]
  return <span role="img" aria-label={cardName(card)} className={`playing-card ${suitOf(card)%2?'red':''} ${best?'best':''}`}>
    <b>{name}<small>{symbol}</small></b><strong>{symbol}</strong><b>{name}<small>{symbol}</small></b>
  </span>
}
function CardRow({cards,hidden=false,selected}:{cards:Card[];hidden?:boolean;selected?:Card[]}){
  return <div className="card-row">{cards.map((c,i)=><Face key={hidden?i:c} hidden={hidden} card={c} best={selected?.includes(c)}/>)}</div>
}
const placement:Record<number,number[][]>={
  2:[[50,99],[50,1]],
  3:[[50,99],[77,6],[23,6]],
  4:[[50,99],[99,50],[50,1],[1,50]],
  5:[[50,99],[99,51],[69,2],[31,2],[1,51]],
  6:[[50,99],[99,52],[77,7],[50,1],[23,7],[1,52]],
  7:[[50,99],[94,75],[94,25],[66,1],[34,1],[6,25],[6,75]],
  8:[[50,99],[93,78],[98,35],[76,6],[50,1],[24,6],[2,35],[7,78]],
  9:[[50,99],[82,89],[99,55],[93,18],[65,1],[35,1],[7,18],[1,55],[18,89]],
}
function seatStyle(n:number,s:number){
  const [x,y]=placement[n][s]
  const columns=n<5?n-1:Math.min(4,Math.ceil((n-1)/2))
  const ix=n-s-1,second=ix>=columns,amount=second?n-columns-1:columns
  const left=(ix%columns+.5)/amount*100
  return {'--seat-x':x+'%','--seat-y':y+'%','--phone-x':left+'%','--phone-row':second?1:0,'--cols':columns} as CSSProperties
}
function SeatPanel({p,ids,open,s}:Props&{s:number}) {
  const x=p.people[s],id=ids[s],live=p.street!=='done'&&p.current===s
  const hidden=p.street!=='done'&&(s!==0||!x.seen)
  const seat=s===p.dealer?p.kind==='texas'&&p.people.length===2?'庄·小盲':'庄':p.kind==='three'?'':s===blinds(p).small?'小盲':s===blinds(p).big?'大盲':''
  const status=x.prize>0?`收回 ${fmt(x.prize)}`:!x.beans&&!x.folded?'已全下':x.last||(!x.seen?'未看牌':'')
  return <div style={seatStyle(p.people.length,s)} className={`poker-seat seat-${s} ${s===0?'personal':'other'} ${live?'acting':''} ${x.folded?'folded':''}`}>
    <button className="poker-name" onClick={()=>open('score')} title={id.name+' · '+id.description+' · '+fmt(x.beans)+' 豆'}>
      <i className={`portrait-${s}`}><Portrait seat={id.portrait??s} src={id.icon}/></i><span><b>{id.name}</b><small className={x.beans>=100000?'long-balance':''}>
        <Coin/><span className="balance-text">{fmt(x.beans)} 豆</span><span className="balance-number">{x.beans}</span>
      </small></span>
      {seat&&<em>{seat}</em>}
      <ReactionBadge seat={s} name={id.name}/>
    </button>
    <CardRow cards={x.cards} hidden={hidden} selected={x.rank?.cards}/>
    <small className={'seat-action'+(!status&&p.street!=='done'?' quiet':'')}>{status||(p.street==='done'?'结算':'等待行动')}</small>
  </div>
}
function Desk({p,ids}:Pick<Props,'p'|'ids'>){
  const isThree=p.kind==='three'
  const self=p.people[0]
  const last=p.logs.filter(l=>l.seat!==undefined&&l.text!=='收回').at(-1)
  const activeName=namesBySeat(ids)[p.current]
  const rank=(!self.seen||self.folded)?undefined:isThree?threeCard(self.cards):p.board.length>=3?holdem(self.cards.concat(p.board)):undefined
  return <div className="desk-middle">
    <div className="pot-sum"><Coin/><small>底池</small><b>{fmt(invested(p))}</b> 豆</div>
    {isThree?<div className="chips-center">
      <div className="chip-piles">{[4,7,5].map((n,j)=><div key={j}>{Array.from({length:n},(_,i)=><i key={i} style={{'--height':i} as CSSProperties}/>)}</div>)}</div>
      <span>闷注 {p.price}　看牌 {p.price*2}</span>
    </div>:<div className="community" aria-label="公共牌">{[0,1,2,3,4].map(i=>p.board[i]!==undefined?<Face key={i} card={p.board[i]}/>:<span key={i} className="slot">{i===3?'转':i===4?'河':'◆'}</span>)}</div>}
    <div className="poker-message" aria-live="polite"><span>{p.street==='done'?p.reason:p.current===0?'轮到你行动':`${activeName} 思考中`}</span></div>
    <small className="desk-note">{rank?'我的牌型 · '+rank.label:last?.seat!==undefined?`${ids[last.seat].name} ${last.text} ${last.amount||''}`:''}</small>
  </div>
}
function ActionBar({p,ids,act,open,auto,automate}:Props&{act:(a:Action)=>void;auto:boolean;automate:(v:boolean)=>void}){
  const [popup,set]=useState<'compare'|'raise'|'allin'|null>(null)
  const [bet,setBet]=useState(0)
  const moves=actions(p)
  const raise=moves.filter(m=>m.type==='raise')
  const compare=moves.filter(m=>m.type==='compare')
  const limits=raiseLimits(p)
  const three=p.kind==='three'
  const mine=p.people[0]
  const canAct=p.current===0&&p.street!=='done'&&!auto
  const doAction=(m:Action)=>{set(null);act(m)}
  const list=['look','fold','check','call','raise','compare','allin'] as const
  const names=namesBySeat(ids)
  return <div className="poker-bar">
    <div className="my-stake"><small>本局已投入</small><b><Coin/>{fmt(mine.paid)} 豆</b></div>
    <div className="poker-buttons">
      {p.street==='done'?<button className="btn gold" onClick={()=>open('result')}><Trophy/>本局结算</button>:
        canAct?list.map(t=>{
          const m=moves.find(action=>action.type===t)
          if(!m)return null
          return <button key={t} className={'btn '+(t==='allin'?'red':t==='call'||t==='check'?'gold':t==='look'?'dark':'')}
            onClick={()=>{
              if(t==='compare'||t==='allin')set(t)
              else if(t==='raise'){setBet(limits.min);set('raise')}
              else doAction(m)
            }}>{t==='look'&&<Eye/>}{t==='raise'?(three||p.price?'加注':'下注'):t==='compare'?'比牌':t==='allin'?'全下':describe(p,m)}</button>
        }):<div className="action-pause">{auto?'本地 AI 托管中':mine.folded?'已弃牌，正在观战':mine.beans===0?'已全下，等待摊牌':'等待其他玩家行动'}</div>}
    </div>
    <button className={'btn bot-control '+(auto?'dark':'')} disabled={p.street==='done'} onClick={()=>{set(null);automate(!auto)}}>{auto?<Pause/>:<Bot/>}{auto?'取消托管':'自动托管'}</button>
    {canAct&&popup==='compare'&&<Modal title="选择比牌对手" icon={Spade} close={()=>set(null)} className="narrow">
      <p>本次比牌需 {cost(p)*2} 豆。点数相同由发起者出局。</p>
      <div className="compare-choices">{compare.map(a=><button key={a.target} className="btn" onClick={()=>doAction(a)}>{names[a.target]}<ArrowRight/></button>)}</div>
    </Modal>}
    {canAct&&popup==='raise'&&<Modal title={p.price?'加注':'下注'} icon={Spade} close={()=>set(null)} className="narrow" footer={three?undefined:<>
      <button className="btn" onClick={()=>set(null)}>取消</button><button className="btn gold" disabled={!Number.isInteger(bet)||bet<limits.min||bet>=limits.max} onClick={()=>doAction({type:'raise',to:bet})}>确认投入 {Math.max(0,bet-mine.bet)} 豆</button></>}>
      {!three&&<div className="raise-box"><label>本轮总投入<input aria-label="本轮总投入" type="number" min={limits.min} max={limits.max-1} value={bet||''} onChange={e=>setBet(Number(e.target.value))}/></label>
        <input type="range" aria-label="调整加注金额" min={limits.min} max={limits.max-1} value={bet} onChange={e=>setBet(Number(e.target.value))}/>
        <small>最少 {limits.min} 豆，最多 {limits.max-1} 豆，全下请使用独立按钮。</small></div>}
      <div className="compare-choices">{raise.map(a=><button key={a.to} className={'btn '+(!three&&bet===a.to?'gold':'')} onClick={()=>three?doAction(a):setBet(a.to)}>{describe(p,a)}</button>)}</div>
    </Modal>}
    {canAct&&popup==='allin'&&<Modal title="确认全下" icon={Spade} close={()=>set(null)} className="narrow" footer={<>
      <button className="btn" onClick={()=>set(null)}>取消</button><button className="btn red" onClick={()=>doAction({type:'allin'})}>确认全下</button></>}>
      <p>全下会投入剩余的 {fmt(mine.beans)} 豆。无人跟进的超额部分在结算时退回。</p>
    </Modal>}
  </div>
}

export function Room(props:Props&{act:(a:Action)=>void;auto:boolean;automate:(v:boolean)=>void}) {
  const {p,open,ids,network}=props
  const three=p.kind==='three'
  return <main className={`poker-room ${p.kind} count-${p.people.length} ${p.people.length!==4?'variable':''} ${p.street==='done'?'settled':''}`}>
    <div className="poker-top"><b><Spade size={17}/>{pokerNames[p.kind]}</b><span>第 {p.number}{props.rounds?`/${props.rounds}`:''} 局 · {p.people.length} 人</span><i/>
      <span>{three?`第 ${p.lap} / 10 轮`:streets[p.street]}</span><span className="table-base">{three?`底豆 ${p.base}`:`盲注 ${p.base}/${bigBlindOf(p)}`}</span>
      <div/><button aria-label={network?'查看房间':'新开一局'} onClick={()=>open(p.kind)}><RotateCcw size={16}/><span>{network?'查看房间':'新开一局'}</span></button>
      <button aria-label="玩法说明" onClick={()=>open('help')}><BookOpen size={16}/><span>玩法说明</span></button>
    </div>
    <div className="poker-stage"><div className="poker-felt"><div className="stitch"/>
      <Desk p={p} ids={ids}/>{seatIds(p).map(s=><SeatPanel key={s} p={p} s={s} ids={ids} open={open}/>)}</div></div>
    <ActionBar key={p.number} {...props}/>
  </main>
}

function RulesText({kind}:{kind:PokerKind}){
  const three=kind==='three'
  return <div className="poker-help"><h3>{three?'三张底牌，逐轮比牌':'两张手牌，五张公共牌'}</h3>
    {three?<><p>各家先付一份底豆，每人三张暗牌。庄家右手边先行动。可以闷牌跟注、看牌、加注或弃牌。看牌后，同档费用翻倍。加注档位为底豆的 1、2、4、8 倍。</p>
      <p>第 2 轮起可选一名对手比牌，费用是本次跟注的两倍，牌小者出局。同牌型按点数比较，完全相同则发起者出局。满十轮或余豆不足以跟注时开牌，平局均分。</p></>:
      <><p>庄家后两家下小盲、大盲。双人桌由庄家下小盲，翻牌前先行动，翻牌后由大盲先行动。翻牌前从大盲下一位开始，从翻牌起每轮由庄家后首位可行动的玩家开始。可过牌、跟注、下注、加注、弃牌或全下。</p>
      <p>翻牌发三张，转牌和河牌各发一张。以七张中的最佳五张牌比较，允许只用公共牌。全下不足一次完整加注时不会立即重开加注权。按各家实际投入分主池和边池，平分时余豆从庄家后依次分配。</p></>}
    <h3>牌型从大到小</h3><div className="fan-table">{[...(three?threeRanks:texasRanks)].reverse().join(' ＞ ')}</div>
    <p>A 可接在 2 之前组成最小顺子，不能跨越 K 和 2。花色不分大小。{three?'不同花 235 按散牌计算。':''}</p>
    <p>本局结算时所有人亮出底牌，包括{three?'比牌出局和':''}弃牌的玩家。已出局的玩家不参与分池。</p>
  </div>
}
export function Players({kind,count,choose}:{kind:PokerKind;count:number;choose:(n:number)=>void}){
  const {max,best}=limits[kind]
  return <div className="players-picker"><div><b>牌桌人数</b><small>推荐 {best} 人 · 含自己</small></div>
    <div role="group" aria-label="牌桌人数">{Array.from({length:max-1},(_,i)=>i+2).map(n=><button type="button" key={n} aria-label={n+' 人桌'} aria-pressed={count===n} onClick={()=>choose(n)}>{n}</button>)}</div></div>
}
export function Stakes({kind,base,bigBlind,initial,set}:{kind:PokerKind;base:number;bigBlind:number;initial:number;set:(base:number,bigBlind:number)=>void}){
  if(kind==='three')return <BaseRow value={base} set={n=>set(n,bigBlind)} max={Math.floor(initial/2)}/>
  return <Row label="小盲 / 大盲"><div className="stake-edit blind-edit">
    <Segmented options={[[1,'1/2'],[5,'5/10'],[10,'10/20'],[20,'20/40']]} value={bigBlind===2*base?base:0} set={n=>set(n,n*2)}/>
    <div className="blind-pair"><div>小盲<NumberBox name="小盲" value={base} set={n=>set(n,bigBlind)} max={initial-1}/></div>
      <div>大盲<NumberBox name="大盲" value={bigBlind} set={n=>set(base,n)} min={base+1} max={initial}/></div></div>
  </div></Row>
}
export function Start({kind,start,close}:Close&{kind:PokerKind;start:(base:number,count:number,bigBlind:number)=>void}){
  const [base,set]=useState(5),[big,blind]=useState(10)
  const [count,choose]=useState(limits[kind].best)
  const issue=stakeError(kind,base,startingBeans,undefined,big)
  return <Modal title={pokerNames[kind]} icon={Spade} close={close} className="narrow" footer={<><button className="btn" onClick={close}>取消</button><button className="btn gold" disabled={!!issue} onClick={()=>start(base,count,big)}><Play/>开始对局</button></>}>
    <div className="settings-box"><Players kind={kind} count={count} choose={choose}/><Stakes kind={kind} base={base} bigBlind={big} initial={startingBeans} set={(n,b)=>{set(n);blind(b)}}/></div>
    {issue&&<p className="stake-warning" role="alert">{issue}</p>}
    <RulesText kind={kind}/>
  </Modal>
}
export function Dialogs({network,p,ids,open,panel,next,close,series,between}:Props&Close&{panel:Panel;next:()=>void;series?:ReactNode;between?:boolean}){
  const names=namesBySeat(ids),done=p.street==='done'
  if(panel==='help')return <Modal icon={BookOpen} title={pokerNames[p.kind]+' · 玩法说明'} close={close}><RulesText kind={p.kind}/></Modal>
  if(panel==='history')return <Modal icon={History} title="牌局记录" close={close}>
    <div className="history-list">{[...p.logs].reverse().map((l,i)=><div key={i} className="history-row poker-log"><small>{p.logs.length-i}</small><b>{l.seat===undefined?'牌桌':names[l.seat]}</b>
      <span>{l.text}{l.target!==undefined?` · ${names[l.target]}`:''}{l.cards&&<CardRow cards={l.cards}/>}</span><strong>{l.amount?`${l.amount} 豆`:''}</strong></div>)}</div>
  </Modal>
  if(panel!=='result'&&panel!=='score')return null
  return <Modal className={'poker-scores'+(p.people.length>=5?' many-seats':'')} title={panel==='result'?'本局结算':'记分牌'} icon={Trophy} close={close} footer={<>
    <button className="btn push" onClick={()=>open('history')}><History/>牌局记录</button>
    {done&&!between?<button className="btn gold" onClick={next}>{network?'返回房间':'下一局'}<ArrowRight/></button>:<button className="btn gold" onClick={close}><Check/>{between?'查看牌桌':'继续对局'}</button>}
  </>}>
    <div className="score-head"><b>{pokerNames[p.kind]} · {p.reason||streets[p.street]}</b><span>底池 {fmt(invested(p))} 豆</span></div>
    {series}
    {p.board.length>0&&<div className="showdown-board"><CardRow cards={p.board}/></div>}
    <div className="score-grid"><div className="score-row score-labels"><span>牌手</span><span>底牌</span><span>{done?'盈亏':'投入'}</span><span>余额</span></div>
      {seatIds(p).map(s=>{const x=p.people[s];const canSee=done||s===0&&x.seen
        const out=x.folded?(x.last==='比牌出局'?'比牌出局':'已弃牌'):''
        const hand=canSee&&done?(x.rank?.label??(p.kind==='three'?threeCard(x.cards).label:p.board.length>=3?holdem(x.cards.concat(p.board)).label:'')):''
        return <div className={`score-row ${s===0?'mine':''}`} key={s}><span className="who"><b>{names[s]}</b></span><span>
          <CardRow hidden={!canSee} cards={x.cards}/><small>{[out,hand].filter(Boolean).join(' · ')||(done?'胜出':x.last)}</small>
        </span>{done?<Change value={x.beans-p.starting[s]}/>:<span>{x.paid}</span>}<strong><Coin/>{x.beans}</strong></div>})}
    </div>
    {p.pots.map((pot,i)=><div key={i} className="pot-line"><b>{pot.title} · {pot.value} 豆</b><span>{pot.winners.map(s=>`${names[s]} +${pot.awards[s]}`).join('，')}</span></div>)}
  </Modal>
}
