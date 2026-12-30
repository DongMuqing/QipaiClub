import type { Poker, PokerKind } from '../poker/engine'
import { seats } from '../game/tiles'
import { modeName, type Round, type RoundRecord } from '../game/types'
import { archive, read } from '../store'

export const startingBeans=10000
export type Game='mahjong'|PokerKind
export type Table={kind:'mahjong';g:Round}|{kind:'poker';p:Poker}
export interface Entry { name:string; number:number; delta:number; balance:number; detail:string; time:number; type?:Game }
export interface Session {
  table:Table|null; balances:number[]; history:RoundRecord[]; entries:Entry[]; serial:number; dealer:number
}
export function getSession():Session {
  return read<Session>(saveKey,()=>({table:null,balances:seats.map(()=>startingBeans),history:[],entries:[],serial:0,dealer:0}))
}
export const saveKey=typeof ALL_GAMES!=='undefined'&&ALL_GAMES?'hall.all.v2':'hall.mahjong.v2'
export function done(t:Table|null){return !t||(t.kind==='mahjong'?t.g.phase==='finished':t.p.street==='done')}
export function beanTotals(t:Table,previous:number[]=[]){
  const balances=t.kind==='mahjong'?t.g.players.map(x=>x.score):t.p.people.map(x=>x.beans)
  return [...balances,...previous.slice(balances.length)]
}
export function title(t:Table){return t.kind==='mahjong'?modeName(t.g.rules):ALL_GAMES?(t.p.kind==='three'?'炸金花':'德州扑克'):''}
export function record(s:Session,table:Table,names:string[],early=false):Session {
  const balances=beanTotals(table,s.balances)
  const mahjong=table.kind==='mahjong'
  const start=mahjong?table.g.startingScores:table.p.starting
  const item:Entry={name:title(table),number:s.serial,delta:balances[0]-start[0],balance:balances[0],time:Date.now(),
    type:mahjong?'mahjong':table.p.kind,
    detail:early?'提前离桌':mahjong?table.g.ending==='three'?'三家已胡':table.g.ending==='first'?'首轮胡牌':'牌墙摸完':table.p.reason||'本局结束'}
  const history=mahjong?[archive(table.g,names),...s.history].slice(0,30):s.history
  return {...s,table,balances,history,entries:[item,...s.entries].slice(0,100),dealer:mahjong?table.g.nextDealer:(table.p.dealer+1)%table.p.people.length}
}
export function replenish(s:Session,min:number,count=s.balances.length):Session {
  const balances=Array.from({length:Math.max(s.balances.length,count)},(_,i)=>{
    const b=s.balances[i]??startingBeans
    return i<count&&b<min?startingBeans:b
  })
  if(balances[0]===s.balances[0])return {...s,balances}
  const subsidy:Entry={name:'补充豆子',number:s.serial,delta:balances[0]-s.balances[0],balance:balances[0],time:Date.now(),detail:'余豆不足，免费补充'}
  return {...s,balances,entries:[subsidy,...s.entries].slice(0,100)}
}
