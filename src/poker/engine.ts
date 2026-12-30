type Seat=number
import { deck,holdem,threeCard,type Card,type Rank } from './cards'

export const pokerNames={three:'炸金花',texas:'德州扑克'}
export type PokerKind=keyof typeof pokerNames
export type Street='blind'|'preflop'|'flop'|'turn'|'river'|'done'
export const streets: Record<Street,string>={blind:'闷牌',preflop:'翻牌前',flop:'翻牌',turn:'转牌',river:'河牌',done:'本局结算'}
export interface PokerPlayer {
  cards:Card[]; beans:number; paid:number; bet:number; folded:boolean; seen:boolean
  lastBet:number|null; last:string; prize:number; rank?:Rank; show:boolean
}
export type Action={type:'fold'|'look'|'check'|'call'|'allin'}|{type:'raise';to:number}|{type:'compare';target:Seat}
export interface PokerLog {seat?:Seat; text:string; amount?:number; target?:Seat; cards?:Card[]}
export interface Pot {title:string;value:number;winners:Seat[];awards:number[]}
export interface Poker {
  kind:PokerKind; number:number; dealer:Seat; current:Seat; starting:number[]; people:PokerPlayer[]
  pack:Card[]; burns:Card[]; board:Card[]; street:Street; base:number; bigBlind?:number; price:number; minRaise:number
  pending:Seat[]; lap:number; logs:PokerLog[]; pots:Pot[]; reason?:string
}
export const limits={three:{min:2,max:8,best:5},texas:{min:2,max:9,best:6}}
export const seatIds=(p:Poker)=>p.people.map((_,s)=>s)
// Older saved Texas hands stored only the small blind.
export const bigBlindOf=(p:Poker)=>p.bigBlind??p.base*2
export function blinds(p:Poker){
  const count=p.people.length
  const small=count===2?p.dealer:(p.dealer+1)%count
  return {small,big:(small+1)%count}
}
export const invested=(p:Poker)=>p.people.reduce((a,x)=>a+x.paid,0)
export const inHand=(p:Poker)=>seatIds(p).filter(s=>!p.people[s].folded)
const able=(p:Poker)=>inHand(p).filter(s=>p.people[s].beans>0)
const order=(p:Poker,after:Seat)=>p.people.map((_,i)=>(after+1+i)%p.people.length)
export const cost=(p:Poker,s=p.current)=>p.kind==='three'?p.price*(p.people[s].seen?2:1):Math.min(p.people[s].beans,Math.max(0,p.price-p.people[s].bet))
export const threeLimits=(p:Poker)=>[1,2,4,8].map(n=>n*p.base)

function info(p:Poker,text:string,cards?:Card[]){p.logs.push({text,cards})}
function mark(p:Poker,s:Seat,text:string,amount=0,target?:Seat){
  const player=p.people[s]
  if(amount<0||amount>player.beans||!Number.isInteger(amount)) throw new Error('豆子不足')
  player.beans-=amount;player.paid+=amount;player.bet+=amount
  player.last=text+(amount?' '+amount:'')
  p.logs.push({seat:s,text,amount,target})
}
export function newPoker(kind:PokerKind,number=1,dealer:Seat=0,balances=[10000,10000,10000,10000],base=5,rng:()=>number=Math.random,bigBlind=base*2):Poker {
  const count=balances.length
  if(!Number.isInteger(dealer)||dealer<0||dealer>=count||count<2||count>limits[kind].max) throw new Error('本桌人数或庄家设置不正确')
  if(kind==='texas'&&(!Number.isSafeInteger(bigBlind)||bigBlind<=base))throw new Error('大盲必须大于小盲')
  const minimum=kind==='texas'?bigBlind:base*2
  if (base<=0||!Number.isSafeInteger(base)||balances.some(b=>!Number.isSafeInteger(b)||b<minimum)) throw new Error('不足以支付底豆或盲注')
  const pack=deck(rng),three=kind==='three'
  const people:PokerPlayer[]=balances.map(beans=>({cards:[],beans,paid:0,bet:0,folded:false,seen:!three,lastBet:null,last:'',prize:0,show:false}))
  const p:Poker={kind,number,dealer,starting:[...balances],current:(dealer+1)%count,people,pack,burns:[],board:[],street:three?'blind':'preflop',
    base,bigBlind:three?undefined:bigBlind,price:three?base:bigBlind,minRaise:minimum,pending:[],lap:1,logs:[],pots:[]}
  const {small,big}=blinds(p)
  const deal=order(p,!three&&count===2?big:dealer)
  for(let n=0;n<(three?3:2);++n)for(const s of deal)people[s].cards.push(pack.pop()!)
  if(three){
    for(const s of seatIds(p))mark(p,s,'底豆',base)
    p.pending=order(p,dealer)
  }else{
    mark(p,small,'小盲',base);mark(p,big,'大盲',bigBlind)
    p.pending=order(p,big).filter(s=>people[s].beans>0)
    p.current=p.pending[0]
  }
  return p
}

export function raiseLimits(p:Poker){
  const me=p.people[p.current]
  const min=p.price+p.minRaise,max=me.bet+me.beans
  // A short all-in does not reopen action for a player who already acted.
  const reopened=me.lastBet===null||me.lastBet===0||p.price-me.lastBet>=p.minRaise
  const canRaise=able(p).length>=2 && reopened && max>p.price
  return {min,max,canRaise}
}
export function actions(p:Poker):Action[]{
  if(p.street==='done')return []
  const s=p.current,me=p.people[s],due=cost(p)
  const out:Action[]=[]
  if(p.kind==='three'){
    const multiplier=me.seen?2:1
    if(!me.seen)out.push({type:'look'})
    if(me.beans>=due)out.push({type:'call'})
    for(const to of threeLimits(p))if(to>p.price && me.beans>=to*multiplier)out.push({type:'raise',to})
    if(p.lap>1 && me.beans>=2*due)for(const other of inHand(p))if(other!==s)out.push({type:'compare',target:other})
  }else{
    const {min,max,canRaise}=raiseLimits(p)
    if(due===0)out.push({type:'check'})
    else if(due<me.beans)out.push({type:'call'})
    if(canRaise){
      const pot=invested(p)+due
      for(const to of new Set([min,p.price+Math.round(pot/2),p.price+pot]))if(to>=min && to<max)out.push({type:'raise',to})
    }
    if(canRaise||me.beans<=due)out.push({type:'allin'})
  }
  out.push({type:'fold'})
  return out
}
export function legalPoker(p:Poker,a:Action) {
  if(a.type==='raise'&&p.kind==='texas'&&p.street!=='done'){
    const {min,max,canRaise}=raiseLimits(p)
    return canRaise&&Number.isInteger(a.to)&&a.to>=min&&a.to<max
  }
  return actions(p).some(x=>x.type===a.type&&(!('to'in x)||'to'in a&&x.to===a.to)&&(!('target'in x)||'target'in a&&x.target===a.target))
}
function winners(p:Poker,eligible:Seat[]) {
  const top=Math.max(...eligible.map(s=>p.people[s].rank!.value))
  return order(p,p.dealer).filter(s=>eligible.includes(s)&&p.people[s].rank!.value===top)
}
function award(p:Poker,title:string,value:number,who:Seat[]) {
  if(!value||!who.length)throw new Error('无效的牌池结算')
  const awards=seatIds(p).map(()=>0)
  who.forEach((s,i)=>{
    const amount=Math.floor(value/who.length)+Number(i<value%who.length)
    p.people[s].prize+=amount;p.people[s].beans+=amount;awards[s]=amount
  })
  p.pots.push({title,value,winners:who,awards})
}
export function settle(p:Poker,reason:string) {
  if(p.street==='done')return
  const alive=inHand(p)
  p.street='done';p.reason=reason;p.pending=[]
  // Reveal every hand at the end, independently of who is eligible for a
  // payout. Do not invent a board if the game ended before the flop.
  for(const x of p.people){
    x.show=true
    x.rank=p.kind==='three'?threeCard(x.cards):p.board.length>=3?holdem(x.cards.concat(p.board)):undefined
  }
  if(alive.length===1){
    award(p,'底池',invested(p),alive)
  }else{
    if(p.kind==='three')award(p,'底池',invested(p),winners(p,alive))
    else {
      // Each all-in creates a cap. Folded chips count, but folded hands cannot win.
      // Never split a pot at an unrelated folded player's contribution. Splitting
      // such layers separately would give out odd beans more than once in a tie.
      const cuts=[...new Set(alive.map(s=>p.people[s].paid).filter(Boolean))].sort((a,b)=>a-b)
      let prior=0
      for (const cap of cuts){
        const payers=seatIds(p).filter(s=>p.people[s].paid>prior)
        const value=payers.reduce<number>((n,s)=>n+Math.min(p.people[s].paid,cap)-prior,0)
        prior=cap
        const eligible=alive.filter(s=>p.people[s].paid>=cap)
        if(payers.length===1)award(p,'未跟注退回',value,eligible)
        else award(p,p.pots.length?`边池 ${p.pots.length}`:'主池',value,winners(p,eligible))
      }
      const remainder=p.people.reduce((n,x)=>n+Math.max(0,x.paid-prior),0)
      if(remainder)award(p,'附加底池',remainder,winners(p,alive.filter(s=>p.people[s].paid===prior)))
    }
  }
  if(p.pots.reduce((sum,x)=>sum+x.value,0)!==invested(p))throw new Error('底池结算有误')
  info(p,reason)
  for(const s of seatIds(p))if(p.people[s].prize)p.logs.push({seat:s,text:'收回',amount:p.people[s].prize})
}

function threeStep(p:Poker,a:Action){
  const s=p.current,me=p.people[s]
  if(a.type==='look'){
    me.seen=true;mark(p,s,'看牌')
    // Looking doubles the call immediately, even though the turn stays here.
    if(me.beans<cost(p))settle(p,'余豆不足，提前开牌')
    return
  }
  if(a.type==='fold'){me.folded=true;mark(p,s,'弃牌')}
  if(a.type==='call')mark(p,s,me.seen?'跟注':'闷注',cost(p))
  if(a.type==='raise'){p.price=a.to;mark(p,s,me.seen?'加注':'闷加',cost(p))}
  if(a.type==='compare'){
    mark(p,s,'比牌',2*cost(p),a.target)
    const other=p.people[a.target]
    const lose=threeCard(me.cards).value>threeCard(other.cards).value?a.target:s
    p.people[lose].folded=true
    p.people[lose].last='比牌出局'
    p.logs.push({seat:lose,text:'比牌出局'})
  }
  if(inHand(p).length===1)return settle(p,a.type==='compare'?'比牌决胜':'其余玩家已弃牌')
  p.pending=p.pending.filter(i=>i!==s&&!p.people[i].folded)
  if(!p.pending.length){
    if(p.lap>=10)return settle(p,'十轮开牌')
    ++p.lap;p.pending=order(p,p.dealer).filter(i=>!p.people[i].folded)
    info(p,`第 ${p.lap} 轮`)
  }
  if(inHand(p).some(i=>p.people[i].beans<cost(p,i)))return settle(p,'余豆不足，提前开牌')
  p.current=p.pending[0]
}
function nextStreet(p:Poker) {
  if(p.street==='river')return settle(p,'河牌摊牌')
  const count=p.board.length===0?3:1
  p.burns.push(p.pack.pop()!)
  const publicCards=p.pack.splice(-count)
  p.board.push(...publicCards)
  p.street=p.board.length===3?'flop':p.board.length===4?'turn':'river'
  info(p,streets[p.street],publicCards)
  for (const x of p.people){x.bet=0;x.lastBet=null;if(!x.folded&&x.beans)x.last=''}
  p.price=0;p.minRaise=bigBlindOf(p)
  p.pending=order(p,p.dealer).filter(s=>able(p).includes(s))
  if(p.pending.length<2){nextStreet(p);return}
  p.current=p.pending[0]
}
function texasStep(p:Poker,a:Action){
  const s=p.current,me=p.people[s]
  const due=cost(p)
  if(a.type==='fold'){me.folded=true;mark(p,s,'弃牌')}
  else if(a.type==='check')mark(p,s,'过牌')
  else if(a.type==='call')mark(p,s,'跟注',due)
  else if(a.type==='raise'||a.type==='allin'){
    const to=a.type==='raise'?a.to:me.bet+me.beans
    const increment=to-p.price
    mark(p,s,a.type==='allin'?'全下':p.price?'加注':'下注',to-me.bet)
    if(increment>0){
      if(increment>=p.minRaise)p.minRaise=increment
      p.price=to
      p.pending=order(p,s).filter(i=>i!==s&&!p.people[i].folded&&p.people[i].beans&&p.people[i].bet<to)
    }
  }
  me.lastBet=p.price
  p.pending=p.pending.filter(i=>i!==s&&!p.people[i].folded&&p.people[i].beans>0)
  if(inHand(p).length===1)return settle(p,'其余玩家已弃牌')
  if(!p.pending.length||able(p).length===1&&cost(p,p.pending[0])===0)return nextStreet(p)
  p.current=p.pending[0]
}
export function pokerStep(p:Poker,a:Action):Poker {
  if(!legalPoker(p,a))throw new Error('当前不可执行此操作')
  const next:Poker=typeof structuredClone==='function'?structuredClone(p):JSON.parse(JSON.stringify(p))
  if(next.kind==='three')threeStep(next,a)
  else texasStep(next,a)
  return next
}
