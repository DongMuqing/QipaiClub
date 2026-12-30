import { counts, exchangeNames, face, offset, orderTiles, seats, shuffle, suit, suitNames, suits, tileName, type Seat, type Tile } from './tiles'
import { valueOf, waits } from './scoring'
import { defaultRules, meldNames, type Claim, type EventKind, type MeldType, type Move, type Offer, type Player, type Round, type Rules, type Value } from './types'

export function newRound(rules: Rules = defaultRules, number = 1, dealer: Seat = 0,
  scores = [10000, 10000, 10000, 10000], random: () => number = Math.random): Round {
  const wall = shuffle(random)
  const players = seats.map((i): Player => ({
    hand: orderTiles(wall.splice(0, 13)), melds: [], river: [], missing: null,
    score: scores[i], win: null, passed: -1, sent: [], received: [],
  }))
  const drawn = wall.pop()!
  players[dealer].hand.push(drawn)
  return {
    number, dealer, nextDealer: dealer, rules: { ...rules }, wall, players, drawn, startingScores: [...scores],
    phase: rules.exchange ? 'exchange' : 'missing', current: 0, direction: 1 + Math.floor(random() * 3),
    claim: null, discard: null, winners: [], ledger: [], kongId: 0, activeKong: null, transferred: [],
    logs: [{ kind: 'info', seat: dealer, text: `第 ${number} 局坐庄，${rules.exchange ? '换三张' : '开始定缺'}` }],
  }
}

function log(g: Round, kind: EventKind, text: string, seat?: Seat, tile?: Tile) {
  g.logs.push({ kind, text, seat, tile })
}

function pay(g: Round, from: Seat, to: Seat, amount: number, reason: string, kong?: number) {
  amount=Math.min(g.players[from].score,amount)
  if (!amount || from === to) return
  g.players[from].score -= amount
  g.players[to].score += amount
  g.ledger.push({ from, to, amount, reason, kong })
}

const active = (g: Round) => seats.filter(s => !g.players[s].win)
const after = (g: Round, from: Seat) => [1, 2, 3].map(i => offset(from, i)).filter(s => !g.players[s].win)

export function eligibleDiscards(p: Player) {
  const forced = p.hand.filter(t => suit(t) === p.missing)
  return forced.length ? forced : p.hand
}
// Exchange and declaration are shared decisions. `current` is just the first
// unresolved seat in these phases, so a simulator can still advance by one move.
export const choosing = (g:Round) => g.phase==='exchange'||g.phase==='missing'
export function hasChosen(g:Round, seat:Seat) {
  const player=g.players[seat]
  // Other seats' private choices are replaced by a boolean in a LAN view.
  return choosing(g) && (player.chosen ?? (g.phase==='exchange'?player.sent.length===3:player.missing!==null))
}
export function canAct(g:Round, seat:Seat) {
  return seats.includes(seat) && (choosing(g) ? !hasChosen(g,seat) : g.phase!=='finished' && g.current===seat)
}
export function legalMoves(g: Round, seat:Seat=g.current): Move[] {
  if (!canAct(g,seat)) return []
  const p = g.players[seat]
  if (g.phase === 'claim') {
    const offers = g.claim!.offers
    const choices = offers.find(o => o.seat === g.current)!.choices
    return offers.some(o => o.answer === 'hu') ? choices.filter(m => m.type === 'hu' || m.type === 'pass') : choices
  }
  if (g.phase === 'missing') return suits.map(suit => ({ type: 'missing', suit }))
  const moves: Move[] = []
  if (g.phase === 'exchange') {
    for (const s of suits) {
      const f = p.hand.filter(t => suit(t) === s)
      for (let i = 0; i < f.length; ++i) for (let j = i + 1; j < f.length; ++j) {
        for (let k = j + 1; k < f.length; ++k) moves.push({ type: 'exchange', tiles: [f[i], f[j], f[k]] })
      }
    }
    return moves
  }
  if (g.drawn !== null) {
    if (winValue(g, g.current)) moves.push({ type: 'hu' })
    if (p.wins?.length) return [...moves,{type:'discard',tile:g.drawn}]
    if (g.wall.length) {
      const a = counts(p.hand)
      for (const t of p.hand) {
        if (suit(t) === p.missing) continue
        if (a[face(t)] === 4) {
          moves.push({ type: 'concealedKong', tile: t })
          a[face(t)] = 0
        }
        if (p.melds.some(m => m.type === 'pong' && face(m.tiles[0]) === face(t))) moves.push({ type: 'addedKong', tile: t })
      }
    }
  }
  for (const tile of eligibleDiscards(p)) moves.push({ type: 'discard', tile })
  return moves
}

export function sameMove(a: Move, b: Move): boolean {
  if (a.type !== b.type) return false
  if ('tile' in a) return 'tile' in b && a.tile === b.tile
  if (a.type === 'missing' && b.type === 'missing') return a.suit === b.suit
  if (a.type === 'exchange' && b.type === 'exchange') return Array.isArray(b.tiles) && b.tiles.length === 3 && a.tiles.every(t => b.tiles.includes(t))
  return true
}

function winValue(g: Round, seat: Seat, claim?: Claim) {
  const p = g.players[seat]
  return valueOf(p, claim ? p.hand.concat(claim.tile) : p.hand, g.rules,
    { self: !claim, afterKong: g.activeKong !== null, rob: claim?.rob, last: !g.wall.length })
}

function draw(g: Round, seat: Seat, kong = false) {
  if (g.rules.mode==='classic'&&g.winners.length) return finish(g,'first')
  if (g.rules.mode!=='flow'&&g.winners.length >= 3) return finish(g, 'three')
  if (!g.wall.length) return finish(g, 'wall')
  const p = g.players[seat]
  const t = kong ? g.wall.shift()! : g.wall.pop()!
  if (!kong) g.activeKong = null
  p.hand.push(t)
  p.passed = -1
  g.phase = 'play'
  g.current = seat
  g.drawn = t
  log(g, 'draw', kong ? '杠后补牌' : '摸牌', seat, seat === 0 ? t : undefined)
}

function finish(g: Round, reason: 'wall' | 'three' | 'first') {
  g.phase = 'finished'
  g.ending = reason
  g.claim = null
  if (reason === 'wall' && g.rules.settleDraw) {
    const rest = active(g).filter(s=>!g.players[s].wins?.length)
    const max = rest.map(s => {
      const p = g.players[s]
      p.flowerPig = p.hand.some(t => suit(t) === p.missing)
      const ready = waits(p, g.rules)
      p.ready = !!ready.length
      log(g, 'info', p.flowerPig ? '花猪' : p.ready ? '已听牌' : '未听牌', s)
      return Math.max(0, ...ready.map(w => w.value.amount))
    })
    for (const s of rest) {
      const p = g.players[s]
      if (p.ready) continue
      for (const item of g.ledger.slice()) {
        if (item.kong && item.to === s && !g.transferred.includes(item.kong)) pay(g, s, item.from, item.amount, '退税')
      }
      rest.forEach((to, i) => {
        if (p.flowerPig && !g.players[to].flowerPig) pay(g, s, to, g.rules.base * 2 ** g.rules.cap, '查花猪')
        else if (!p.flowerPig && max[i] > 0) pay(g, s, to, max[i], '查大叫')
      })
    }
  }
  log(g, 'finish', reason === 'wall' ? '牌墙摸完，本局结束' : reason==='first'?'首轮胡牌，本局结束':'三家胡牌，本局结束')
}

function win(g: Round, s: Seat, from: Seat, tile: Tile, v: Value) {
  const self = s === from
  const whoPays = self ? after(g, s) : [from]
  for (const payer of whoPays) pay(g, payer, s, v.amount, `${self ? '自摸' : '点炮'} · ${v.fan} 番`)
  if (!g.winners.length) g.nextDealer = s
  if(!g.winners.includes(s))g.winners.push(s)
  const p=g.players[s]
  const won={ ...v, from, self, tile, place: g.winners.indexOf(s)+1 }
  if(g.rules.mode==='flow') {
    // In blood-flow a self-drawn winning tile is set aside, a claimed tile
    // stays in the river. The same thirteen-tile wait is retained for later wins.
    p.wins??=[]
    p.wins.push(won)
    if(self) p.hand=orderTiles(p.hand.filter(t=>t!==tile))
    g.drawn=null
  }else p.win=won
  log(g, 'win', `${self ? '自摸' : '胡牌'} · ${v.patterns.join('、')} · ${v.fan} 番`, s, tile)
}

function kong(g: Round, s: Seat, type: Exclude<MeldType, 'pong'>, tile: Tile, from = s) {
  const p = g.players[s]
  if (type === 'addedKong') {
    const meld = p.melds.find(m => m.type === 'pong' && face(m.tiles[0]) === face(tile))!
    meld.type = type
    meld.tiles.push(tile)
  } else {
    const tiles = p.hand.filter(t => face(t) === face(tile))
    if (type === 'openKong') tiles.push(tile)
    p.melds.push({ tiles, from, type })
  }
  p.hand = orderTiles(p.hand.filter(t => face(t) !== face(tile)))
  g.activeKong = ++g.kongId
  const amount = g.rules.base * (type === 'addedKong' ? 1 : 2)
  for (const payer of type === 'openKong' ? [from] : after(g, s)) {
    pay(g, payer, s, amount, meldNames[type], g.kongId)
  }
  log(g, 'meld', meldNames[type], s, tile)
  draw(g, s, true)
}

function openClaims(g: Round, from: Seat, tile: Tile, rob = false) {
  const claim: Claim = { from, tile, rob, offers: [] }
  for (const s of after(g, from)) {
    const p = g.players[s]
    if (suit(tile) === p.missing) continue
    const choices: Move[] = []
    const value = winValue(g, s, claim)
    if (g.rules.mode!=='self' && value && value.fan > p.passed) choices.push({ type: 'hu' })
    if (!rob && g.wall.length && !p.wins?.length) {
      const same = p.hand.filter(t => face(t) === face(tile)).length
      if (same === 3) choices.push({ type: 'openKong' })
      if (same >= 2) choices.push({ type: 'pong' })
    }
    if (choices.length) claim.offers.push({ seat: s, choices: [...choices, { type: 'pass' }] })
  }
  // Ask all potential winners before melds. A pong must never block a second win.
  const canWin = (o: Offer) => Number(o.choices.some(c => c.type === 'hu'))
  claim.offers.sort((a, b) => canWin(b) - canWin(a))
  g.claim = claim
  g.phase = 'claim'
  resolve(g)
}

function resolve(g: Round) {
  const claim = g.claim!
  const { offers, tile, from, rob } = claim
  const won = offers.filter(o => o.answer === 'hu').map(o => o.seat)
  const next = offers.find(o => !o.answer && (!won.length || o.choices.some(c => c.type === 'hu')))
  if (next) { g.current = next.seat; return }
  g.claim = null
  const origin = g.players[from]
  if (won.length) {
    if (rob) {
      origin.hand = orderTiles(origin.hand.filter(t => t !== tile))
      origin.river.push(tile)
      g.discard = { seat: from, tile }
      log(g, 'meld', '补杠被抢', from, tile)
    }
    if (!g.winners.length && won.length > 1) g.nextDealer = from
    const nextDealer = g.nextDealer
    const first = !g.winners.length
    for (const s of won) win(g, s, from, tile, winValue(g, s, claim)!)
    if (won.length > 1) {
      log(g, 'info', won.length === 2 ? '一炮双响' : '一炮三响', from)
      if (first) g.nextDealer = nextDealer
    }
    if (!rob && g.activeKong && g.rules.transfer) {
      const gain = g.ledger.filter(i => i.kong === g.activeKong).reduce((n, x) => n + x.amount, 0)
      g.transferred.push(g.activeKong)
      won.forEach((s, i) => pay(g, from, s, Math.floor(gain / won.length) + Number(i < gain % won.length), '呼叫转移'))
    }
    draw(g, after(g, g.rules.mode==='flow'?from:won[won.length - 1])[0])
    return
  }
  if (rob) return kong(g, from, 'addedKong', tile)
  const take = offers.find(o => o.answer === 'openKong') || offers.find(o => o.answer === 'pong')
  if (!take) return draw(g, after(g, from)[0])
  origin.river.pop()
  g.discard = null
  if (take.answer === 'openKong') return kong(g, take.seat, 'openKong', tile, from)
  const p = g.players[take.seat]
  const pair = p.hand.filter(t => face(t) === face(tile)).slice(0, 2)
  p.hand = p.hand.filter(t => !pair.includes(t))
  p.melds.push({ type: 'pong', tiles: [...pair, tile], from })
  log(g, 'meld', '碰', take.seat, tile)
  g.activeKong = null
  g.current = take.seat
  g.phase = 'play'
  g.drawn = null
}

function exchange(g: Round) {
  for (const s of seats) {
    const p = g.players[s]
    p.received = [...g.players[offset(s, -g.direction)].sent]
    p.hand = orderTiles(p.hand.filter(t => !p.sent.includes(t)).concat(p.received))
  }
  log(g, 'exchange', `${exchangeNames[g.direction]}换三张`)
  log(g, 'exchange', `换入${g.players[0].received.map(tileName).join('、')}`, 0)
  g.current = 0
  g.phase = 'missing'
}

function beginPlay(g: Round) {
  g.phase = 'play'
  g.current = g.dealer
  for (const s of seats) log(g, 'missing', `定缺${suitNames[g.players[s].missing!]}`, s)
  const dealer = g.players[g.dealer]
  // The original extra tile may have been exchanged away.
  g.drawn = dealer.hand.includes(g.drawn!) ? g.drawn : dealer.received[2]
  dealer.hand = orderTiles(dealer.hand.filter(t => t !== g.drawn)).concat(g.drawn!)
}

export function step(state: Round, move: Move, s:Seat=state.current): Round {
  if (!legalMoves(state,s).some(m => sameMove(m, move))) throw new Error('该操作不符合本局规则')
  const g: Round = typeof structuredClone === 'function' ? structuredClone(state) : JSON.parse(JSON.stringify(state))
  const p = g.players[s]
  if (g.phase === 'claim') {
    const offer = g.claim!.offers.find(o => o.seat === s)!
    offer.answer = move.type
    if (move.type !== 'hu' && offer.choices.some(c => c.type === 'hu')) p.passed = winValue(g, s, g.claim!)!.fan
    if (move.type === 'pass') log(g, 'pass', '过', s)
    resolve(g)
  } else if (move.type === 'exchange') {
    p.sent = [...move.tiles]
    const next=seats.find(i=>canAct(g,i))
    if (next===undefined) exchange(g)
    else g.current=next
  } else if (move.type === 'missing') {
    p.missing = move.suit
    const next=seats.find(i=>canAct(g,i))
    if (next===undefined) beginPlay(g)
    else g.current=next
  } else if (move.type === 'discard') {
    p.hand = orderTiles(p.hand.filter(t => t !== move.tile))
    p.river.push(move.tile)
    g.drawn = null
    g.discard = { seat: s, tile: move.tile }
    log(g, 'discard', '打出', s, move.tile)
    openClaims(g, s, move.tile)
  } else if (move.type === 'hu') {
    win(g, s, s, g.drawn!, winValue(g, s)!)
    draw(g, after(g, s)[0])
  } else if (move.type === 'concealedKong') kong(g, s, move.type, move.tile)
  else if (move.type === 'addedKong') openClaims(g, s, move.tile, true)
  return g
}
