// One integer per physical tile. Four distinct copies of each of the 27 faces.
export type Tile = number
export type Suit = 0 | 1 | 2
export type Seat = 0 | 1 | 2 | 3
export const seats: Seat[] = [0, 1, 2, 3]
export const suits: Suit[] = [0, 1, 2]
export const suitNames = ['万', '筒', '条']
export const numerals = [...'一二三四五六七八九']
export const directions = ['东', '南', '西', '北']
export const exchangeNames = ['', '逆时针', '对家', '顺时针']
export const face = (t: Tile) => Math.floor(t / 4)
export const suit = (t: Tile) => Math.floor(t / 36) as Suit
export const rank = (t: Tile) => face(t) % 9 + 1
export const tileName = (t: Tile) => numerals[rank(t) - 1] + suitNames[suit(t)]
export const orderTiles = (list: Tile[]) => list.sort((a, b) => a - b)
export const offset = (from: Seat, count: number) => ((from + count + 4) % 4) as Seat
export const wind = (seat: Seat, dealer: Seat) => directions[offset(seat, -dealer)]
export function counts(tiles: Tile[]) {
  const a: number[] = Array(27).fill(0)
  for (const t of tiles) a[face(t)]++
  return a
}

export function shuffle(random: () => number = Math.random) {
  const deck = Array.from({ length: 108 }, (_, i) => i)
  for (let i = deck.length - 1; i > 0; --i) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let z = Math.imul(seed ^ (seed >>> 15), seed | 1)
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61)
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296
  }
}
