import type { Seat, Suit, Tile } from './tiles'

export const variants = {
  battle: {name:'血战到底', label:'胡牌者退场，三家胡或牌墙摸完', end:'三家胡牌', source:'自摸、点炮', exchange:true},
  flow: {name:'血流成河', label:'胡后锁定听口，可重复胡到牌墙摸完', end:'牌墙摸完', source:'可多次胡', exchange:true},
  classic: {name:'经典川麻', label:'有人胡牌即结束，支持一炮多响', end:'有人胡牌', source:'自摸、点炮', exchange:false},
  self: {name:'自摸专场', label:'只许自摸，仍可碰杠，三家胡后结束', end:'三家胡牌', source:'只限自摸', exchange:true},
}
export type Variant = keyof typeof variants
export const modes = Object.keys(variants) as Variant[]
export const modeName = (rules:Rules) => variants[rules.mode??'battle'].name
export const latestWin = (p:Player) => p.win ?? p.wins?.[p.wins.length-1] ?? null

export interface Rules {
  mode: Variant
  base: number
  cap: number
  exchange: boolean
  selfDraw: 'base' | 'fan'
  settleDraw: boolean
  transfer: boolean
}

export const defaultRules: Rules = {
  mode:'battle', base: 10, cap: 3, exchange: true, selfDraw: 'base', settleDraw: true, transfer: true,
}

export type MeldType = 'pong' | 'openKong' | 'concealedKong' | 'addedKong'
export const meldNames: Record<MeldType, string> = {
  pong: '碰', openKong: '直杠', concealedKong: '暗杠', addedKong: '补杠',
}
export interface Meld { type: MeldType; from: Seat; tiles: Tile[] }
export interface Value { patterns: string[]; fan: number; rawFan: number; amount: number }
export interface Win extends Value { place: number; from: Seat; tile: Tile; self: boolean }

export interface Player {
  hand: Tile[]
  melds: Meld[]
  river: Tile[]
  missing: Suit | null
  score: number
  win: Win | null
  wins?: Win[]
  passed: number
  sent: Tile[]
  received: Tile[]
  chosen?: boolean
  ready?: boolean
  flowerPig?: boolean
}

export type Move =
  | { type: 'exchange'; tiles: Tile[] }
  | { type: 'missing'; suit: Suit }
  | { type: 'discard' | 'concealedKong' | 'addedKong'; tile: Tile }
  | { type: 'hu' | 'pong' | 'openKong' | 'pass' }

export interface Offer {
  seat: Seat
  choices: Move[]
  answer?: Move['type']
}
export interface Claim {
  from: Seat
  tile: Tile
  rob: boolean
  offers: Offer[]
}
export type Phase = 'exchange' | 'missing' | 'play' | 'claim' | 'finished'
export type EventKind = 'info' | 'exchange' | 'missing' | 'discard' | 'draw' | 'meld' | 'win' | 'pass' | 'finish'
export interface LogEvent { kind: EventKind; text: string; seat?: Seat; tile?: Tile }
export interface Payment { from: Seat; to: Seat; amount: number; reason: string; kong?: number }
export interface Round {
  number: number
  rules: Rules
  dealer: Seat
  nextDealer: Seat
  phase: Phase
  current: Seat
  players: Player[]
  wall: Tile[]
  direction: number
  startingScores: number[]
  drawn: Tile | null
  claim: Claim | null
  discard: { seat: Seat; tile: Tile } | null
  winners: Seat[]
  logs: LogEvent[]
  ledger: Payment[]
  kongId: number
  activeKong: number | null
  transferred: number[]
  ending?: 'wall' | 'three' | 'first'
}

export interface RoundRecord {
  mode?: Variant
  number: number
  dealer: Seat
  end: Round['ending']
  winners: Seat[]
  scores: number[]
  delta: number[]
  names: string[]
  ledger: Payment[]
  logs: LogEvent[]
}
