export type Card=number
export const suits=['♠','♥','♣','♦']
export const suitNames=['黑桃','红桃','梅花','方块']
export const ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A']
export const suitOf=(card:Card)=>Math.floor(card/13)
export const rankOf=(card:Card)=>card%13+2
export const cardText=(card:Card)=>suits[suitOf(card)]+ranks[card%13]
export const cardName=(card:Card)=>suitNames[suitOf(card)]+ranks[card%13]
export const texasRanks=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺','皇家同花顺']
export const threeRanks=['散牌','对子','顺子','同花','同花顺','豹子']
export function deck(rng:()=>number=Math.random){
  const a=Array.from({length:52},(_,i)=>i)
  for(let i=51;i>0;--i){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a
}
export type Rank={cards:Card[];level:number;label:string;value:number}
const descending=(a:number,b:number)=>b-a
// Base 15 gives each kicker a digit, so no suit ever breaks a tie.
function rank(cards:Card[],level:number,kickers:number[]):Rank {
  let value=level
  for(let i=0;i<5;++i)value=value*15+(kickers[i]??0)
  return {cards,level,label:(cards.length===3?threeRanks:texasRanks)[level],value}
}
function evaluate(cards:Card[]):Rank {
  const three=cards.length===3
  const values=cards.map(rankOf).sort(descending)
  const freq=new Map<number,number>()
  for (const n of values)freq.set(n,(freq.get(n)||0)+1)
  const groups=[...freq.keys()].sort((a,b)=>freq.get(b)!-freq.get(a)!||b-a)
  const flush=cards.every(c=>suitOf(c)===suitOf(cards[0]))
  const last=values.length-1
  const unique=groups.length===values.length
  const high=!unique?0:values[0]-values[last]===last?values[0]:values[0]===14&&values[1]===values.length&&values[last]===2?values[1]:0
  const main=freq.get(groups[0]),other=freq.get(groups[1])
  if(three){
    if(main===3)return rank(cards,5,groups)
    if(flush&&high)return rank(cards,4,[high])
    if(flush)return rank(cards,3,values)
    if(high)return rank(cards,2,[high])
    return rank(cards,main===2?1:0,groups)
  }
  if(high&&flush)return rank(cards,high===14?9:8,[high])
  if(main===4)return rank(cards,7,groups)
  if(main===3&&other===2)return rank(cards,6,groups)
  if(flush)return rank(cards,5,values)
  if(high)return rank(cards,4,[high])
  return rank(cards,main===3?3:other===2?2:main===2?1:0,groups)
}
export function threeCard(cards:Card[]){
  if(cards.length!==3)throw new Error('需要三张牌')
  return evaluate(cards)
}
export function holdem(cards:Card[]){
  if(cards.length<5||cards.length>7)throw new Error('需要五至七张牌')
  if(cards.length===5)return evaluate(cards)
  let best:Rank|undefined
  for(let i=0;i<cards.length;i++)for(let j=cards.length===6?6:i+1;j<=6;j++){
    const current=evaluate(cards.filter((_,k)=>k!==i&&k!==j))
    if(!best||current.value>best.value)best=current
  }
  return best!
}
