import { counts, rank, suit, type Tile } from './tiles'
import type { Player, Rules, Value } from './types'

// Consume the first non-empty face, trying triplets and sequences independently.
// Backtracking matters for hands that admit both a high-value and a normal split.
function groups(a: number[], terminalsOnly: boolean, start = 0): boolean {
  while (start < 27 && !a[start]) ++start
  if (start === 27) return true
  const r = start % 9
  if (a[start] >= 3 && (!terminalsOnly || r === 0 || r === 8)) {
    a[start] -= 3
    const ok = groups(a, terminalsOnly, start)
    a[start] += 3
    if (ok) return true
  }
  if (r < 7 && a[start + 1] && a[start + 2] && (!terminalsOnly || r === 0 || r === 6)) {
    --a[start]; --a[start + 1]; --a[start + 2]
    const ok = groups(a, terminalsOnly, start)
    ++a[start]; ++a[start + 1]; ++a[start + 2]
    return ok
  }
  return false
}

function standard(a: number[], terminalsOnly = false) {
  for (let i = 0; i < 27; ++i) {
    if (a[i] < 2 || (terminalsOnly && ![0, 8].includes(i % 9))) continue
    a[i] -= 2
    const ok = groups(a, terminalsOnly)
    a[i] += 2
    if (ok) return true
  }
  return false
}

export interface Circumstances {
  self?: boolean
  afterKong?: boolean
  rob?: boolean
  last?: boolean
}

export function valueOf(p: Player, tiles: Tile[], rules: Rules, how: Circumstances = {}): Value | null {
  if (tiles.length + 3 * p.melds.length !== 14 || p.missing === null) return null
  const all = [...tiles, ...p.melds.flatMap(m => m.tiles)]
  if (all.some(t => suit(t) === p.missing)) return null
  const a = counts(tiles)
  const total = counts(all)
  if (total.some(n => n > 4)) return null
  const pairs = !p.melds.length && a.every(n => n % 2 === 0)
  if (!pairs && !standard(a)) return null

  let rawFan = 0
  const patterns: string[] = []
  const add = (name: string, n = 1) => { patterns.push(name); rawFan += n }
  const roots = total.filter(n => n === 4).length
  const allPongs = a.filter(n => n === 2).length === 1 && a.every(n => n === 0 || n === 2 || n === 3)
  if (pairs) add(roots ? '龙七对' : '七对', 2)
  else {
    if (allPongs) {
      add('碰碰胡')
      if (p.melds.length === 4) add('金钩钓')
      if (all.every(t => [2, 5, 8].includes(rank(t)))) add('将对', 2)
    }
    if (standard(a, true) && p.melds.every(m => [1, 9].includes(rank(m.tiles[0])))) add('带幺九', 2)
  }
  if (all.every(t => suit(t) === suit(all[0]))) add('清一色', 2)
  if (!patterns.length) add('平胡', 0)
  if (roots) add(`${roots} 根`, roots)
  if (how.rob) add('抢杠胡')
  else if (how.afterKong) add(how.self ? '杠上花' : '杠上炮')
  if (how.last) add(how.self ? '海底捞月' : '海底炮')
  if (how.self) add(rules.selfDraw === 'fan' ? '自摸加番' : '自摸加底', rules.selfDraw === 'fan' ? 1 : 0)
  const fan = Math.min(rawFan, rules.cap)
  const amount = rules.base * (2 ** fan + (how.self && rules.selfDraw === 'base' ? 1 : 0))
  return { patterns, rawFan, fan, amount }
}

export function waits(p: Player, rules: Rules, hand = p.hand) {
  const out: { tile: Tile; value: Value }[] = []
  if (hand.length + p.melds.length * 3 !== 13 || hand.some(t => suit(t) === p.missing)) return out
  for (let i = 0; i < 27; i++) {
    const tile = i * 4
    const value = valueOf(p, [...hand, tile], rules)
    if (value) out.push({ tile, value })
  }
  return out
}
