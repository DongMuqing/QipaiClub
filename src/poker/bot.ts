import { modelChoice } from '../ai/client'
import type { Provider } from '../ai/providers'
import { cardText, holdem, rankOf, suitOf, threeCard } from './cards'
import { actions, bigBlindOf, cost, inHand, invested, pokerNames, pokerStep, streets, type Action, type Poker } from './engine'

export function describe(p:Poker,a:Action){
  switch(a.type){
    case 'look':return '看牌'
    case 'check':return '过牌'
    case 'fold':return '弃牌'
    case 'compare':return `比牌 座位${a.target}，付${2*cost(p)}豆`
    case 'raise':return p.kind==='three'?`加注 ${a.to*(p.people[p.current].seen?2:1)} 豆`:`${p.price?'加注':'下注'}至 ${a.to} 豆`
    case 'call':return `${p.kind==='three'&&!p.people[p.current].seen?'闷注':'跟注'} ${cost(p)} 豆`
    case 'allin':return `全下 ${p.people[p.current].beans} 豆`
  }
}
export function pokerPrompt(p:Poker) {
  const choices=actions(p)
  const table=p.people.map((me,index)=>({座位:index,余豆:me.beans,投入:me.paid,本轮:me.bet,状态:me.folded?'弃牌':me.last||'在场',
    已看牌:me.seen,手牌:index===p.current&&me.seen?me.cards.map(cardText):undefined}))
  const data={人数:p.people.length,你的座位:p.current,底池:invested(p),当前阶段:p.kind==='three'?`第${p.lap}轮`:streets[p.street],庄家:p.dealer,
    公共牌:p.board.map(cardText),...(p.kind==='texas'?{小盲:p.base,大盲:bigBlindOf(p),最小加注额:p.minRaise}:{底豆:p.base}),牌桌:table,可选操作:choices.map((a,i)=>`${i}.${describe(p,a)}`)}
  const explanation=p.kind==='three'?'豹子最大，其次同花顺、同花、顺子、对子、散牌。看牌后投入翻倍，比牌费用为跟注两倍。同点数发起者输。':'用两张底牌和公共牌组成最强的五张牌，结合底池、筹码与位置判断。'
  return {prompt:`你在玩${pokerNames[p.kind]}。${explanation}从可选操作里选择一个编号。\n${JSON.stringify(data)}`,choices}
}
export async function remotePoker(p:Poker,provider:Provider,signal:AbortSignal) {
  const {prompt,choices}=pokerPrompt(p)
  return choices[await modelChoice(provider,prompt,choices.length,signal)]
}

// Strategy uses only the seat's visible cards, board and posted bets.
export function pokerBot(p:Poker,rng:()=>number=Math.random):Action {
  const list=actions(p),me=p.people[p.current]
  const find=(kind:Action['type'])=>list.find(v=>v.type===kind)
  const check=find('check'),call=find('call'),raise=find('raise'),fold=find('fold')!
  if (p.kind==='three'){
    if(!me.seen){
      if(p.lap>=3||p.price>2*p.base||rng()<.5)return find('look')!
      return call||fold
    }
    const h=threeCard(me.cards)
    const compare=list.filter(a=>a.type==='compare')
    if(h.level===0&&p.lap>1&&rng()<.47)return fold
    if(compare.length&&(p.lap>=4||rng()<.28))return compare[Math.floor(rng()*compare.length)]
    if(raise && rng()<(h.level>1?.56:h.level===1?.28:.08))return raise
    return call||fold
  }
  const [a,b]=me.cards.map(rankOf)
  const sameSuit=me.cards.every(c=>suitOf(c)===suitOf(me.cards[0]))
  const pre=a===b?.55+a*.024:(Math.max(a,b)+Math.min(a,b)*.6)/32+Number(sameSuit)*.09+Number(Math.abs(a-b)<=2)*.05
  const hand=p.board.length>=3?holdem([...me.cards,...p.board]):null
  const value=hand?Math.min(1,.12+hand.level*.145+pre*.25+Number(me.cards.some(c=>p.board.some(v=>rankOf(v)===rankOf(c))))*.11):pre
  const odds=cost(p)/(cost(p)+invested(p))
  const pressure=cost(p)/Math.max(1,me.beans)
  const target=value+rng()*.24-.13
  if (!check && target < odds+.13+pressure*.3+(inHand(p).length-2)*.025) return fold
  if (raise && (p.price<=bigBlindOf(p)*4 || value>.83) && rng()<Math.max(.045,target-.41))return raise
  return check||call||(value>.52?find('allin'):undefined)||fold
}

export function leavePoker(p:Poker){
  let next=p
  // A departure folds the human hand when possible. All-ins stay eligible.
  for(let i=0;i<500&&next.street!=='done';++i){
    next=pokerStep(next,next.current===0?{type:'fold'}:pokerBot(next))
  }
  if(next.street!=='done')throw new Error('离桌结算未完成')
  return next
}
