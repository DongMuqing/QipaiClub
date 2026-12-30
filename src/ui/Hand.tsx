import { useMemo } from 'react'
import { ArrowUp, Bot, Check, Lightbulb, LoaderCircle, Pause, RotateCcw, Sparkles, Trophy } from 'lucide-react'
import { Piece } from '../art/Tiles'
import { canAct, choosing, eligibleDiscards, hasChosen, legalMoves } from '../game/engine'
import { chooseExchange, chooseMissing } from '../game/bot'
import { waits } from '../game/scoring'
import { exchangeNames, orderTiles, seats, suit, suitNames, suits, tileName, type Tile } from '../game/tiles'
import { type Move, type Round } from '../game/types'
import { namesBySeat, type Identity } from '../ai/providers'
import { clack, type Preferences } from '../store'
import { Melds } from './Board'

interface Props {
  g: Round; prefs: Preferences; identities: Identity[]; auto: boolean; stop: () => void
  selected: Tile[]; select: (cards: Tile[]) => void; act: (move: Move) => void; result: () => void
  notify: (text: string) => void
}
function extraMove(m: Move) {
  if (m.type === 'hu') return '胡'
  if (m.type === 'pong') return '碰'
  if (m.type === 'pass') return '过'
  if (m.type === 'openKong') return '杠'
  if (m.type === 'addedKong') return `补杠 ${tileName(m.tile)}`
  if (m.type === 'concealedKong') return `暗杠 ${tileName(m.tile)}`
  return ''
}
export function Hand({g,prefs,identities,auto,stop,selected,select,act,result,notify}: Props) {
  const p = g.players[0]
  const names = namesBySeat(identities)
  const turn = !auto && canAct(g,0)
  const exchange = g.phase === 'exchange'
  const missing = g.phase === 'missing'
  const playable = turn && g.phase === 'play'
  const sorted = exchange || missing ? orderTiles([...p.hand]) : p.hand
  const cards = p.win && !p.win.self ? [...sorted,p.win.tile] : sorted
  const locked=!!p.wins?.length
  const allowed = locked&&g.drawn!==null ? [g.drawn] : eligibleDiscards(p)
  const mustClear = !locked && allowed.length < p.hand.length
  const extras = turn && (g.phase === 'claim' || playable) ? legalMoves(g).filter(m => m.type !== 'discard') : []
  const advice = missing ? chooseMissing(p) : null
  const listening = useMemo(() => prefs.assist && !p.win && !missing && !exchange
    ? waits(p,g.rules,playable ? p.hand.filter(t => t !== selected[0]) : p.hand) : [],
    [p,g.rules,playable,selected,exchange,missing,prefs.assist])
  function pick(t:Tile) {
    if (!turn) return
    if (exchange) {
      if (prefs.sound) clack()
      if (selected.includes(t)) select(selected.filter(v => v !== t))
      else if (selected.length && suit(t) !== suit(selected[0])) notify('换三张须选同一花色，可先取消已选的牌')
      else if (selected.length === 3) notify('已选 3 张，再点选中的牌可取消')
      else select([...selected, t])
    } else if (playable) {
      if (!allowed.includes(t)) { notify(locked?'已胡牌并锁定听口，请打出刚摸的牌':`请先打完定缺的${['万字','筒子','条子'][p.missing!]}`); return }
      if (selected.includes(t) || prefs.singleTap) act({ type: 'discard', tile: t })
      else { select([t]); if (prefs.sound) clack() }
    }
  }
  const action = () => {
    if (g.phase === 'finished') return <button className="btn gold" onClick={result}><Trophy/>本局结算</button>
    if (auto) return <button className="btn dark" onClick={stop}><Pause/>取消托管</button>
    if (p.win) return <div className="status won-status"><Trophy size={16}/>已胡牌 · 观战中</div>
    if (!turn && choosing(g))return <div className="status waiting opening-wait"><Check size={17}/>{exchange?'已确认换牌':`已定缺${suitNames[p.missing!]}`} · 等待 {seats.filter(s=>!hasChosen(g,s)).length} 家</div>
    if (!turn) return <div className="status waiting"><LoaderCircle className="spin" size={17}/><b>{names[g.current]}</b> 思考中</div>
    if (exchange) return <>
      <span className="status exchange-status">选同花色 <b>{selected.length}/3</b></span>
      <button className="btn" onClick={() => select(selected.length ? [] : chooseExchange(p))}>{selected.length ? <><RotateCcw/>重选</>:<><Sparkles/>推荐</>}</button>
      <button className="btn gold" disabled={selected.length !== 3} onClick={() => act({type:'exchange',tiles:selected})}>确认换牌</button>
    </>
    if (missing) return <>
      <span className="status">选择定缺</span>
      {suits.map(s => <button className={`btn missing-button suit-${s}`} key={s} onClick={() => act({type:'missing',suit:s})}>
        缺{suitNames[s]}{s===advice && <small>推荐</small>}
      </button>)}
    </>
    if (g.phase === 'claim' && g.claim) return <>
      <span className="status claim-status"><b>{names[g.claim.from]}</b>{g.claim.rob?'补杠':'打出'}<Piece tile={g.claim.tile}/></span>
      {extras.map(m => <button className={`btn response ${m.type==='hu'?'red':m.type==='pass'?'':'gold'}`} key={m.type} onClick={() => act(m)}>{extraMove(m)}</button>)}
    </>
    return <>
      {extras.map(m => <button className={`btn ${m.type==='hu'?'red':'gold'}`} key={extraMove(m)} onClick={() => act(m)}>{m.type==='hu'?'自摸胡':extraMove(m)}</button>)}
      {selected.length > 0 ? <>
        <button className="btn" onClick={() => select([])}>取消</button>
        <button className="btn gold" onClick={() => act({type:'discard',tile:selected[0]})}><ArrowUp/>出牌</button>
      </> : <span className="status my-turn"><span/>{locked?'听口已锁 · 打摸牌':mustClear ? `请先打缺 · ${suitNames[p.missing!]}` : '轮到你出牌'}</span>}
    </>
  }
  return <>
    <div className="actions" aria-live="polite">{action()}</div>
    {missing && p.received.length > 0 && <div className="received status">{exchangeNames[g.direction]}换入{p.received.map(t=><Piece key={t} tile={t}/>)}</div>}
    {!!listening.length && <div className="received listening status"><Lightbulb size={15}/>听
      {listening.slice(0,7).map(w => <Piece key={w.tile} tile={w.tile}/>)}{listening.length>7 && `等${listening.length}张`}
    </div>}
    <div className="hand" aria-label="我的手牌">
      <Melds p={p}/>
      {cards.map(t => {
        const drawn = !exchange && !missing && (p.win ? p.win.tile === t : g.current === 0 && g.drawn === t)
        const raised = exchange&&p.sent.length>0?p.sent.includes(t):selected.includes(t)
        const forced = playable && mustClear && allowed.includes(t)
        return <button className={`hand-tile ${raised?'raised':''} ${drawn?'drawn':''} ${missing && p.received.includes(t) ? 'incoming':''} ${forced?'forced':''}`}
          onClick={() => pick(t)} key={t} disabled={!(playable || turn && exchange)} aria-label={tileName(t)} aria-pressed={raised}
          title={`${tileName(t)}${forced?' · 缺门优先':raised&&!exchange?' · 再点一次打出':''}`}>
          <Piece tile={t} miniNumber={prefs.numbers}/>
          {exchange && raised && <i className="selected-check"><Check size={14} strokeWidth={3.5}/></i>}
          {forced && <i className={`force suit-${p.missing}`}>缺</i>}
        </button>
      })}
      {auto && <span className="auto-strip"><Bot size={18}/>托管中</span>}
    </div>
  </>
}
