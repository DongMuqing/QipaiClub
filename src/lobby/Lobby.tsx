import { ArrowRight, BookOpen, Bot, ChevronRight, History, Wifi, LogIn, ListChecks, Play, ReceiptText, Settings2, Wallet, Palette } from 'lucide-react'
import { Portrait } from '../art/Portraits'
import type { Identity } from '../ai/providers'
import { variants, type Rules } from '../game/types'

import { Change,Coin, Modal, type Panel } from '../ui/Controls'
import { ModeTable } from '../ui/Dialogs'
import { done, title, startingBeans, type Session } from './session'
import { HeroArt } from './Artwork'
import { android } from '../ai/providers'
import { DiceEntry } from '../dice/DiceRoom'
import './lobby.css'

const money=(n:number)=>n.toLocaleString('en-US')
interface HomeProps {lan:(v:'create'|'join')=>void;session:Session;ids:Identity[];rules:Rules;choose:(r:Rules)=>void;open:(p:Panel)=>void;start:(r:Rules)=>void;resume:()=>void;edit:(r:Rules)=>void}
export function Lobby({lan,session:s,ids,rules,choose,open,start,resume,edit}:HomeProps) {
  const current=s.table
  const games=ALL_GAMES?[
    {key:'mahjong',name:'四川麻将',note:'换三张  ·  定缺  ·  四种玩法'},
    {key:'three',name:'炸金花',note:'2 至 8 人  ·  闷牌  ·  比牌'},
    {key:'texas',name:'德州扑克',note:'2 至 9 人  ·  翻牌  ·  全下'},
  ] as const:[]
  return <main className="lobby">
    <div className="lobby-wrap">
      <div className="lobby-title"><h2><span className="little-line"/>{ALL_GAMES?'游戏大厅':'四川麻将'}</h2>
        <button className="lobby-ledger art-entry" aria-label="更换外观" onClick={()=>open('art')}><Palette size={17}/><span>更换外观</span></button>
        {current?<button className="resume" onClick={resume}><Play size={15} fill="currentColor"/>{done(current)?'查看上局':'继续对局'}<span> · {title(current)}</span><ChevronRight size={16}/></button>
        :<button className="lobby-ledger" onClick={()=>open('wallet')}><History size={17}/>豆子明细<ChevronRight size={15}/></button>}
      </div>
      {ALL_GAMES?<div className="game-choices">{games.map(game=><button className={`game-choice ${game.key}`} key={game.key}
        onClick={()=>game.key==='mahjong'?edit(rules):open(game.key)} aria-label={game.name}>
        <HeroArt kind={game.key}/>
        <span className="game-caption"><span><b>{game.name}</b><small>{game.note}</small></span><i><ArrowRight/></i></span>
      </button>)}</div>:<div className="mahjong-choices">
        <div className="showpiece"><HeroArt kind="mahjong"/><div className="current-style"><b>{variants[rules.mode].name}</b><p>{variants[rules.mode].label}</p></div></div>
        <div className="mode-menu">
          <div className="list-heading"><h3><ListChecks size={20}/>麻将玩法表</h3><button onClick={()=>open('help')}><BookOpen size={16}/>玩法说明</button></div>
          <ModeTable rules={rules} change={choose}/>
          <div className="launch-line"><button className="lobby-ledger" onClick={()=>edit(rules)}><Settings2 size={16}/>底豆 {rules.base} · {rules.cap} 番封顶</button>
            <button className="btn gold" onClick={()=>start(rules)}>开始对局<ArrowRight/></button></div>
        </div>
      </div>}
      {android&&<DiceEntry open={()=>open('dice')}/>}
      <section className="lan-banner">
        <div><Wifi/><span><b>局域网对战</b><small>同一 Wi-Fi · 扫码入座</small></span></div>
        <button className="btn gold" onClick={()=>lan('create')}><Wifi/>创建房间</button>
        <button className="btn" onClick={()=>lan('join')}><LogIn/>加入房间</button>
      </section>
      <div className="friends">
        <div className="list-heading"><h3><Bot size={20}/>同桌牌友</h3><button onClick={()=>open('providers')}>配置对手<ChevronRight size={16}/></button></div>
        <div className={`friend-list people-${ids.length}`}>{ids.map((_,i)=><div className="friend" key={i}>
          <i className={`portrait-${i}`}><Portrait seat={ids[i].portrait??i} src={ids[i].icon}/></i>
          <div><b>{ids[i].name}</b><small>{ids[i].description}</small></div>
          <strong><Coin/>{money(s.balances[i])}</strong>
        </div>)}</div>
      </div>
      <div className="lobby-foot"><span>豆子仅作本地游戏积分</span><i/> v{APP_VERSION}</div>
    </div>
  </main>
}

export function WalletDialog({session,close}: {session:Session;close:()=>void}) {
  const live=session.table&&!done(session.table)
  return <Modal title="豆子明细" icon={Wallet} close={close} className="narrow wallet-dialog">
    <div className="wallet-hero"><span>我的豆子</span><strong><Coin/>{money(session.balances[0])}<small>豆</small></strong></div>
    <p className="note">每家初始 {money(startingBeans)} 豆。{ALL_GAMES?'同一版本内所有玩法共用余额。':''}豆子只用于本地记分，无法充值或兑换。下局余豆不足时会免费补充。</p>
    <h3 className="section-title"><ReceiptText size={17}/>收支记录 <small>最近 100 笔</small></h3>
    <div className="entries">
      {live&&session.table&&<div><span><b>{title(session.table)}</b><small>进行中 · 当前可用余额</small></span><b>{money(session.balances[0])} 豆</b></div>}
      {session.entries.map((entry,i)=><div key={i}><span><b>{entry.name}{entry.type?` · 第 ${entry.number} 局`:''}</b><small>{new Date(entry.time).toLocaleDateString()} · {entry.detail}</small></span>
        <span><Change value={entry.delta}/><small>余额 {money(entry.balance)} 豆</small></span></div>)}
      {session.entries.length<100&&<div><b>初始豆子</b><Change value={startingBeans}/></div>}
    </div>
  </Modal>
}
