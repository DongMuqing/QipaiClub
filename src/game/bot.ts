import { eligibleDiscards, legalMoves, newRound, step } from './engine'
import { counts, face, rank, seats, seeded, suit, suits, type Seat, type Suit, type Tile } from './tiles'
import type { Move, Player, Round } from './types'

// Each suit is independent. Store its best number of incomplete groups for
// each (complete meld count, reserved pair) instead of re-searching all hands.
type Split = [number, number, number]
const cache = new Map<number, Split[]>()
function splits(a: number[]): Split[] {
  let key = 0
  for (const v of a) key = key * 5 + v
  const cached = cache.get(key)
  if (cached) return cached
  const i = a.findIndex(n => n > 0)
  if (i < 0) return [[0, 0, 0]]
  const result = new Map<number, Split>()
  function branch(ids: number[], groups = 0, partial = 0, pair = 0) {
    for (const k of ids) --a[k]
    for (const [m, t, e] of splits(a)) {
      if (pair + e > 1) continue
      const slot = (m + groups) * 2 + e + pair
      if ((result.get(slot)?.[1] ?? -1) < t + partial) result.set(slot, [m + groups, t + partial, e + pair])
    }
    for (const k of ids) ++a[k]
  }
  branch([i])
  if (a[i] >= 3) branch([i, i, i], 1)
  if (a[i + 1] && a[i + 2]) branch([i, i + 1, i + 2], 1)
  if (a[i] >= 2) { branch([i, i], 0, 1); branch([i, i], 0, 0, 1) }
  if (a[i + 1]) branch([i, i + 1], 0, 1)
  if (a[i + 2]) branch([i, i + 2], 0, 1)
  const output = [...result.values()]
  if (cache.size > 32000) cache.clear()
  cache.set(key, output)
  return output
}

export function shanten(a: number[], missing: Suit, open: number) {
  const [x, y] = suits.filter(s => s !== missing).map(s => s * 9)
  const left = splits(a.slice(x, x + 9)), right = splits(a.slice(y, y + 9))
  let best = 8
  if (!open) {
    let pairs = 0
    for (let i = 0; i < 9; ++i) pairs += (a[x + i] >> 1) + (a[y + i] >> 1)
    best = 6 - pairs
  }
  for (const [m, t, e] of left) for (const [n, u, f] of right) {
    if (e + f > 1) continue
    const made = m + n + open
    best = Math.min(best, 8 - made * 2 - Math.min(4 - made, t + u) - e - f)
  }
  return best
}

// Only public tiles and the acting player's hand are visible to either AI.
export function visible(g: Round, seat: Seat) {
  return counts(g.players.flatMap((p, index) => [
    ...p.river, ...p.melds.flatMap(m => m.tiles), ...(seat === index || p.win ? p.hand : []),
    ...(p.wins??[]).filter(w=>w.self).map(w=>w.tile),
  ]))
}

function bond(a: number[], i: number) {
  const r = i % 9
  return (a[i] - 1) * 5 + (r > 0 && a[i - 1] ? 2 : 0) + (r < 8 && a[i + 1] ? 2 : 0)
    + (r > 1 && a[i - 2] ? 1 : 0) + (r < 7 && a[i + 2] ? 1 : 0) + Math.min(r, 8 - r) * 0.18
}
export function chooseMissing(p: Player) {
  const a = counts(p.hand)
  const cost = suits.map(s => p.hand.filter(t => suit(t) === s).reduce((n, t) => n + 1 + bond(a, face(t)) * 0.05, 0))
  return cost.indexOf(Math.min(...cost)) as Suit
}
export function chooseExchange(p: Player) {
  const a = counts(p.hand)
  const choices = suits.map(s => p.hand.filter(t => suit(t) === s).sort((u, v) => bond(a, face(u)) - bond(a, face(v))))
    .filter(f => f.length >= 3)
  const score = (f: Tile[]) => f.length * 5 + f.slice(0, 3).reduce((sum, t) => sum + bond(a, face(t)), 0)
  return choices.sort((u, v) => score(u) - score(v))[0].slice(0, 3)
}

export interface Suggestion { tile: Tile; distance: number; useful: number; score: number }
export function bestDiscard(g: Round, seat = g.current): Suggestion {
  const p = g.players[seat]
  const a = counts(p.hand), known = visible(g, seat)
  const missing = p.missing!
  const options = p.wins?.length && g.drawn!==null ? [g.drawn] : eligibleDiscards(p)
  const evaluated = new Set<number>()
  let best: Suggestion | undefined
  for (const t of options) {
    const i = face(t)
    if (evaluated.has(i)) continue
    evaluated.add(i)
    const connection = bond(a, i)
    --a[i]
    const distance = shanten(a, missing, p.melds.length)
    let useful = 0
    for (let k = 0; k < 27; k++) {
      if (known[k] === 4 || Math.floor(k / 9) === missing) continue
      ++a[k]
      if (shanten(a, missing, p.melds.length) < distance) useful += 4 - known[k]
      --a[k]
    }
    ++a[i]
    const safe = seats.filter(k => k !== seat && !g.players[k].win &&
      (g.players[k].missing === suit(t) || g.players[k].river.some(x => face(x) === i))).length
    const defense = g.wall.length <= 14 ? 0.8 : 0.07
    const score = -100 * distance + useful + defense * (safe + known[i] * 0.4) - connection * 0.06 + Math.abs(rank(t) - 5) * 0.025
    if (!best || score > best.score) best = { tile: t, distance, useful, score }
  }
  return best!
}

export function localMove(g: Round): Move {
  const p = g.players[g.current]
  if (g.phase === 'exchange') return { type: 'exchange', tiles: chooseExchange(p) }
  if (g.phase === 'missing') return { type: 'missing', suit: chooseMissing(p) }
  const options = legalMoves(g)
  const hu = options.find(m => m.type === 'hu')
  if (hu) return hu
  const a = counts(p.hand)
  const prev = shanten(a, p.missing!, p.melds.length)
  for (const m of options) {
    if (m.type === 'openKong' || m.type === 'concealedKong' || m.type === 'addedKong' || m.type === 'pong') {
      const i = face('tile' in m ? m.tile : g.claim!.tile)
      const b = [...a]
      b[i] -= m.type === 'pong' ? 2 : m.type === 'openKong' ? 3 : m.type === 'concealedKong' ? 4 : 1
      const next = shanten(b, p.missing!, p.melds.length + Number(m.type !== 'addedKong'))
      if (next <= prev && (m.type !== 'pong' || next < prev || (a[i] === 2 && prev > 1))) return m
    }
  }
  if (g.phase === 'claim') return { type: 'pass' }
  return { type: 'discard', tile: bestDiscard(g).tile }
}

// A playable opening position for the first visit, replayed through the rules engine.
export function opening(seed = 752) {
  let g = newRound(undefined, 1, 0, undefined, seeded(seed))
  while (g.phase !== 'finished' && (g.wall.length > 39 || g.current !== 0 || g.phase !== 'play' || g.drawn === null)) {
    g = step(g, localMove(g))
  }
  return g
}
