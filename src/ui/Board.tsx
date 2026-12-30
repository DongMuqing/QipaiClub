import { memo, type CSSProperties } from 'react'
import { Bot, Check, Crown, UserRound } from 'lucide-react'
import { Piece } from '../art/Tiles'
import { Portrait } from '../art/Portraits'
import { face, seats, suitNames, tileName, wind, type Seat, type Tile } from '../game/tiles'
import { meldNames, type Player, type Round } from '../game/types'
import { canAct, choosing, hasChosen } from '../game/engine'
import type { Identity } from '../ai/providers'
import { Coin } from './Controls'
import { ReactionBadge } from './Reactions'

function Profile({seat, g, who, open}: {seat: Seat; g: Round; who: Identity; open: () => void}) {
  const p = g.players[seat]
  const isTurn = canAct(g,seat)
  const missing = g.phase !== 'missing' || seat === 0 ? p.missing : null
  const status = hasChosen(g,seat)
  return <button className={`profile pos-${seat} ${isTurn ? 'active' : ''} ${p.win ? 'won' : ''}`} onClick={open}
    title={`${who.name} · ${who.description} · ${wind(seat, g.dealer)}家 · ${p.score} 豆`} aria-label={`查看${who.name}的记分牌`}>
    <span className={`portrait portrait-${seat} ${who.icon ? 'cloud' : ''}`}>
      <Portrait seat={who.portrait??seat} src={who.icon}/>
    </span>
    <span className="presence" style={who.offline?{background:'#d88442'}:undefined}/>
    {missing !== null && <span className={`missing-tag suit-${missing}`}>缺{suitNames[missing]}</span>}
    {g.dealer === seat && <span className="dealer-tag">庄</span>}
    {p.wins?.length ? <span className="win-tag"><Crown size={14}/>胡×{p.wins.length}</span> : p.win ? <span className="win-tag"><Crown size={14}/>{p.win.self ? '自摸' : `${['首','二','三'][p.win.place - 1]}胡`}</span>
      : status ? <span className="win-tag ready-tag"><Check size={13}/>已选</span> : null}
    <span className="nameplate">
      <span className={`profile-name ${who.provider?'remote':''}`}>{seat !== 0 && !who.provider && (who.human?<UserRound size={14}/>:<Bot size={14} strokeWidth={2.6}/>)}<b>{who.name}</b></span>
      <span className="profile-score"><Coin/>{p.score}<small>豆</small></span>
    </span>
    {who.provider && <span className="model-tag">{who.description}</span>}
    <ReactionBadge seat={seat} name={who.name}/>
  </button>
}

const TableSurface = memo(function TableSurface() {
  return <div className="surface" aria-hidden="true">
    <div className="rail"><div className="gold-line"><div className="felt">
      <div className="inlay"/>
      <svg viewBox="0 0 500 424" preserveAspectRatio="none" className="woodcut" fill="none">
        <defs>
          <g id="misty-mountain" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
            <path fill="currentColor" fillOpacity=".15" d="M0 132V72L14 65L31 70L55 48L74 54L93 38L109 61L122 54L135 70L157 67L202 102L226 108L240 133Z"/>
            <path d="M0 73L29 81M0 106Q30 89 64 67L73 70L93 38M70 76Q95 49 99 48L112 68M13 106L44 83L61 78M23 106Q39 88 52 87M64 103L98 73L111 77L132 68M84 98L102 80L119 80M98 97L105 90L125 82L137 83L159 69L161 78L181 96M152 112L190 95M172 95L160 85L150 96M52 51L28 80M0 118H220M95 106H185M198 106H212M7 123H193M23 129H160"/>
            <path d="M5 47H34C47 47 49 37 40 37C41 29 29 27 25 36C18 34 15 41 22 41H28M87 70H140C152 70 154 58 146 57C144 47 127 49 129 58C118 55 119 64 126 64H137M89 27Q98 24 103 31Q107 23 119 24M152 35Q158 32 165 38L179 30"/>
          </g>
        </defs>
        <use href="#misty-mountain" transform="translate(0 294)"/>
        <use href="#misty-mountain" transform="translate(500 130) rotate(180)"/>
      </svg>
      {seats.map(i => <span className={`engraving corner-${i}`} key={i}><i/></span>)}
    </div></div></div>
    {seats.map(i => <div key={i} className={`screw corner-${i}`}/>)}
    <i className="joint joint-top"/><i className="joint joint-bottom"/><i className="joint joint-left"/><i className="joint joint-right"/>
  </div>
})

function Backs({ n, stack = false }: { n:number; stack?:boolean }) {
  return <>{Array.from({length:n}, (_,i) => <i className={`back ${stack?'stack':''}`} key={i}/>)}</>
}

export function Melds({p}: {p:Player}) {
  return <>{p.melds.map(m => <span key={m.tiles[0]} className="meld" title={meldNames[m.type]+tileName(m.tiles[0])}>
    {m.tiles.slice(0,3).map(t => <Piece key={t} tile={t}/>)}
    {m.tiles.length > 3 && <Piece className="fourth" tile={m.tiles[3]}/>}
  </span>)}</>
}

function Lane({ seat, g, selected, numbers }: { seat:Seat; g:Round; selected?:Tile; numbers:boolean }) {
  const p = g.players[seat]
  const stacks = Math.ceil(g.wall.length/2)
  const n = Math.floor(stacks/4) + Number(seat < stacks % 4)
  const size = Math.min(25, 59 / Math.max(1, Math.ceil(p.river.length/6)))
  const reveal = !!p.win || g.phase === 'finished'
  const cards = p.win && !p.win.self ? [...p.hand,p.win.tile] : p.hand
  return <div className={`lane lane-${seat}`} style={{'--angle':`${-90*seat}deg`} as CSSProperties}>
    <div className="river" style={{'--card':`${size}px`} as CSSProperties}>
      {p.river.map(t => <span key={t} className={`river-slot ${g.discard?.tile===t ? 'last' : ''} ${selected!==undefined && face(t)===face(selected)?'match':''}`} title={tileName(t)}>
        <Piece tile={t} miniNumber={numbers}/>
      </span>)}
    </div>
    <div className="wall"><Backs n={n} stack/></div>
    {seat !== 0 && <div className={`opponent-hand ${reveal?'reveal':''}`}>
      {!reveal ? <Backs n={p.hand.length}/> : cards.map(t => <Piece key={t} tile={t}/>)}
      <Melds p={p}/>
    </div>}
  </div>
}

function Display({g, open}: {g:Round;open:()=>void}) {
  return <button className="dial" onClick={open} title="查看记分牌" aria-label={`剩余 ${g.wall.length} 张，查看记分牌`}>
    <span className="dial-inner">
      {seats.map(i => <b key={i} className={`dial-side dial-${i} ${canAct(g,i)?'lit':''}`}>{wind(i,g.dealer)}</b>)}
      <span className="lcd"><i>余牌</i><strong>{String(g.wall.length).padStart(2,'0')}</strong></span>
    </span>
  </button>
}

export interface BoardProps {
  g: Round; identities: Identity[]; selected?: Tile; numbers:boolean; openScores:()=>void
}
export function Board({g, identities, selected, numbers, openScores}: BoardProps) {
  const announce = g.logs.slice(-2).find(l => ['win','meld'].includes(l.kind))
  const phase = choosing(g) ? (g.phase === 'exchange' ? '换三张' : '定缺') : ''
  return <div className="board" aria-label="麻将牌桌">
    <div className="table-machine">
    <TableSurface/>
    {seats.map(s => <Lane key={s} seat={s} g={g} selected={selected} numbers={numbers}/>)}
    <Display g={g} open={openScores}/>
    {phase && <div className="board-phase" aria-live="polite">{phase}<span>{seats.filter(s=>hasChosen(g,s)).length}/4</span></div>}
    {announce && <span className={`callout at-${announce.seat}`} key={g.logs.indexOf(announce)}>{announce.text.split(' · ')[0]}</span>}
    </div>
    {seats.map(s => <Profile key={s} seat={s} who={identities[s]} g={g} open={openScores}/>)}
  </div>
}
