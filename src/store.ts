import { opening } from './game/bot'
import { defaultRules, type Round, type RoundRecord, type Rules } from './game/types'
import { seats } from './game/tiles'

export interface Preferences {
  name: string
  avatar?: number
  sound: boolean
  speed: number
  numbers: boolean
  singleTap: boolean
  assist: boolean
  rules: Rules
}
export const defaults: Preferences = {
  name: '我', avatar:0, sound: true, speed: 650, numbers: false, singleTap: false, assist: true, rules: defaultRules,
}
export interface Match {
  round: Round
  demo: boolean
  history: RoundRecord[]
}
export function archive(g: Round, names: string[]): RoundRecord {
  return {
    number: g.number, mode:g.rules.mode, dealer: g.dealer, scores: g.players.map(p => p.score), end: g.ending,
    names, delta: seats.map(s => g.players[s].score - g.startingScores[s]),
    winners: g.winners, logs: g.logs, ledger: g.ledger,
  }
}

export function read<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem('cm.v1.' + key)
    if (raw) return JSON.parse(raw) as T
  } catch { /* Ignore inaccessible or invalid saves. */ }
  return fallback()
}
export function save(key: string, value: unknown) {
  try { localStorage.setItem('cm.v1.' + key, JSON.stringify(value)); return true }
  catch { return false }
}
export function firstMatch() {
  return read<Match>('table', () => ({ round: opening(), demo: true, history: [] }))
}

// Short, non-musical tile and button impacts. Nothing is fetched over the network.
let audio: AudioContext | undefined
export function unlockAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch { /* Audio is optional. */ }
}
export function clack(kind: 'tap' | 'discard' | 'meld' | 'win' | 'deal' = 'tap') {
  const ctx = audio
  if (!ctx || ctx.state !== 'running') return
  const impacts = {tap:1, discard:2, meld:3, win:4, deal:8}[kind]
  for (let i = 0; i < impacts; ++i) {
    const start = ctx.currentTime + i * (kind === 'discard' ? .036 : .058)
    const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * .09), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    const freq = 1100 + Math.random()*230
    for (let k = 0; k < data.length; ++k) {
      const t = k / ctx.sampleRate
      const click = Math.exp(-t * 290) * (Math.random() - .5)
      const knock = Math.exp(-t*84) * (Math.sin(6.28*t*freq) + .65*Math.sin(6.28*t*freq*2.4))
      data[k] = (click * .33 + knock * .1) * (kind === 'tap' ? .34 : 1) / (1 + i * .32)
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start(start)
  }
}
