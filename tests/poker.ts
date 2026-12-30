import { seeded } from '../src/game/tiles'
import { deck,holdem,ranks,threeCard,type Card } from '../src/poker/cards'
import {actions,bigBlindOf,blinds,cost,invested,legalPoker,limits,newPoker,pokerStep,raiseLimits,seatIds,settle,type Action,type Poker} from '../src/poker/engine'
import {leavePoker,pokerBot,pokerPrompt} from '../src/poker/bot'
import {record,replenish,startingBeans,type Session} from '../src/lobby/session'

declare const ROUNDS:number
declare const EXHAUSTIVE:boolean
let passed=0
function check(value:unknown,text='assertion failed'):asserts value{if(!value)throw new Error(text)}
function same(a:unknown,b:unknown){check(JSON.stringify(a)===JSON.stringify(b),`Expected ${JSON.stringify(b)} but got ${JSON.stringify(a)}`)}
function test(name:string,body:()=>void){body();passed++;console.log(`  ✓ ${name}`)}
const sum=(a:number[])=>a.reduce((n,v)=>n+v,0)
test('德州非倍数盲注实际扣豆、翻牌以后最低下注、短筹码、旧存档与模型可见参数',()=>{
  let p=newPoker('texas',1,0,[100,100,100],7,seeded(923),19)
  same(p.people.map(x=>x.paid),[0,7,19]);same(cost(p),19);same(raiseLimits(p).min,38)
  check(!legalPoker(p,{type:'raise',to:37}));check(legalPoker(p,{type:'raise',to:38}))
  const context=JSON.parse(pokerPrompt(p).prompt.split('\n')[1]);same(context.小盲,7);same(context.大盲,19)
  p=pokerStep(p,{type:'call'});same(cost(p),12);p=pokerStep(p,{type:'call'});p=pokerStep(p,{type:'check'})
  same(p.street,'flop');same(p.minRaise,19);same(raiseLimits(p).min,19);same(invested(p),57)
  p=pokerStep(p,{type:'raise',to:25});same(raiseLimits(p).min,50)
  for(let i=0;i<2;i++)p=pokerStep(p,{type:'call'})
  same(p.street,'turn');same(p.minRaise,19);same(raiseLimits(p).min,19)
  const short=newPoker('texas',1,0,[50,50],37,seeded(44),50)
  same(short.current,0);same(cost(short),13);same(actions(short).map(a=>a.type),['allin','fold'])
  const allIn=pokerStep(short,{type:'allin'});same(allIn.street,'done');same(sum(allIn.people.map(x=>x.beans)),100)
  delete p.bigBlind;same(bigBlindOf(p),14)
})
function cards(text:string){return text.split(' ').map(t=>{const suit='shcd'.indexOf(t.slice(-1)),rank=ranks.indexOf(t.slice(0,-1));check(suit>=0&&rank>=0);return 13*suit+rank})}
function valid(p:Poker){
  const all=p.pack.concat(p.burns,p.board,...p.people.map(x=>x.cards))
  check(all.length===52&&new Set(all).size===52&&all.every(v=>v>=0&&v<52),'lost card')
  const done=p.street==='done'
  for(const s of seatIds(p)){const me=p.people[s];check(me.beans>=0&&Number.isInteger(me.beans)&&me.paid>=me.bet);same(me.beans+me.paid-me.prize,p.starting[s])}
  same(sum(p.people.map(x=>x.beans))+(done?0:invested(p)),sum(p.starting))
  if(done){
    check(p.people.every(x=>x.show),'结算必须展示所有人的牌')
    same(sum(p.pots.map(x=>x.value)),invested(p));same(actions(p),[])
    for(const pot of p.pots){same(sum(pot.awards),pot.value);check(pot.winners.every(s=>!p.people[s].folded))}
  } else {
    check(p.people.every(x=>!x.show&&!x.rank),'结算前必须隐藏底牌和牌型')
    check(!p.people[p.current].folded&&p.people[p.current].beans>0);same(p.current,p.pending[0]);check(actions(p).length>=1)
    check(p.pending.every(s=>!p.people[s].folded&&p.people[s].beans>0))
    if(p.kind==='texas')check(p.board.length===({preflop:0,flop:3,turn:4,river:5} as Record<string,number>)[p.street])
  }
}
const start=(balances?:number[])=>newPoker('texas',1,0,balances,5,seeded(394))
const tri=()=>newPoker('three',1,0,undefined,5,seeded(73))
const take=(p:Poker,...ops:Action[])=>ops.reduce(pokerStep,p)
const call={type:'call'} as const,checkOp={type:'check'} as const,allin={type:'allin'} as const,look={type:'look'} as const

test('炸金花牌型顺序，A23 小于 234，花色不破同点平局',()=>{
  const arranged=['2s 3h 5d','2s 2d Ah','As 2h 3d','2s 6s 9s','Qs Ks As','2s 2c 2h'].map(s=>threeCard(cards(s)))
  arranged.forEach((v,i)=>{same(v.level,i);if(i)check(arranged[i-1].value<v.value)})
  check(threeCard(cards('2d 3h 4s')).value>arranged[2].value)
  same(threeCard(cards('Qh Qs 9s')).value,threeCard(cards('Qd Qc 9d')).value)
  check(threeCard(cards('Kd 2s 2h')).value<threeCard(cards('Ad 2d 2c')).value)
})
test('德州最佳五张牌、两组三条、踢脚、皇家同花顺和 A2345',()=>{
  const arranged=['2s 3h 5d 6c 9s','2s 2h 5d 6c 9s','2s 2h 6d 6c 9s','2s 2h 2c 6c 9s','As 2h 3d 4s 5c','As 2s 3s 4s 6s','As Ah Ad 4s 4c','As Ah Ad Ac Kd','As 2s 3s 4s 5s','10h Jh Qh Kh Ah'].map(s=>holdem(cards(s)))
  arranged.forEach((v,i)=>{same(v.level,i);if(i)check(arranged[i-1].value<v.value)})
  same(holdem(cards('Kh Kc Kd Qs Qd Qc 3s')).value,holdem(cards('Kc Kd Kh Qs Qc')).value)
  same(holdem(cards('Ad 8d 10h Jh Qh Kh Ah')).value,arranged[9].value)
  check(holdem(cards('As 2h 3d 4s 5c 6h')).value>arranged[4].value)
  check(holdem(cards('As Ah Qh 3c 2c')).value>holdem(cards('Ac Ad Jh 10c 9c')).value)
})
test('闷牌后看牌价格翻倍，第二轮比牌，同点发起方出局',()=>{
  let p=tri();valid(p);same(cost(p),5);check(!actions(p).some(x=>x.type==='compare'))
  const hidden=JSON.parse(pokerPrompt(p).prompt.split('\n')[1]);check(hidden.牌桌.every((x:{手牌?:Card[]})=>!x.手牌))
  p=pokerStep(p,look);same(cost(p),10);same(p.current,1)
  const seen=JSON.parse(pokerPrompt(p).prompt.split('\n')[1]);same(seen.牌桌.filter((x:{手牌?:Card[]})=>x.手牌).length,1)
  p=take(p,call,call,call,call);same(p.lap,2);valid(p)
  p.people[1].cards=cards('Qh Qs 9s');p.people[2].cards=cards('Qd Qc 9d')
  p=pokerStep(p,{type:'compare',target:2});same(p.people[1].paid,35);check(p.people[1].folded&&!p.people[2].folded)
  p=tri();for(let i=0;i<40;i++)p=pokerStep(p,call)
  valid(p);same(p.reason,'十轮开牌')
})
test('炸金花看牌后跟注翻倍，余额不足时立即开牌，够跟注时仍可自行选择',()=>{
  for(const count of [2,5,8]){
    const balances=Array(count).fill(200)
    balances[1]=14
    const before=newPoker('three',1,0,balances,5,seeded(132))
    same(cost(before),5);same(before.people[1].beans,9)
    const short=pokerStep(before,look)
    valid(short);same(short.street,'done');same(short.reason,'余豆不足，提前开牌')
    check(short.people.every(x=>x.show&&!x.folded));same(invested(short),5*count)
    balances[1]=15
    const exact=pokerStep(newPoker('three',1,0,balances,5,seeded(132)),look)
    valid(exact);same(exact.street,'blind');same(cost(exact),10);check(legalPoker(exact,call))
    const next=pokerStep(exact,call);valid(next);same(next.street,'done')
  }
})
test('小盲大盲、翻牌转牌河牌顺序，不能越过合法加注下限',()=>{
  let p=start();same(p.current,3);same(invested(p),15);same(cost(p),10)
  check(!legalPoker(p,{type:'raise',to:19})&&!legalPoker(p,checkOp)&&!legalPoker(p,{type:'raise',to:20.5}))
  p=take(p,call,call,call,checkOp);same(p.current,1);same(p.street,'flop')
  for(const street of ['turn','river','done']){p=take(p,checkOp,checkOp,checkOp,checkOp);same(p.street,street);valid(p)}
  same(p.burns.length,3);same(p.pots.length,1);same(p.pots[0].value,40)
})
test('不完整全下不会重新开放已行动座位的加注权，完整加注可重开',()=>{
  let p=start([15,100,100,100]);p=take(p,call,allin,call,call)
  same(p.current,3);same(cost(p),5);check(!raiseLimits(p).canRaise&&!legalPoker(p,allin))
  p=start([20,100,100,100]);p=take(p,call,allin,call,call)
  check(raiseLimits(p).canRaise);same(raiseLimits(p).min,30)
})
test('四人不同筹码全下，主池和两个边池按资格独立分配，超额退回',()=>{
  let p=start([50,100,150,200]);p=take(p,allin,allin,allin,allin);valid(p)
  same(p.board.length,5);same(p.pots.map(x=>x.value),[200,150,100,50]);same(p.pots[3].title,'未跟注退回')
  for(const [i,pot] of p.pots.entries())check(pot.winners.every(s=>s>=i))
  p=start([50,100,150,200]);p.board=cards('2s 4h 6d 8c 10s')
  ;['As Ac','Kh Ks','Qc Qs','Js Jh'].forEach((h,i)=>{p.people[i].cards=cards(h);p.people[i].beans=0;p.people[i].paid=p.starting[i]})
  settle(p,'摊牌');same(p.people.map(x=>x.beans),[200,150,100,50])
})
test('公共牌平局时合并相同资格的底池，弃牌者不分豆，余数从庄后算起',()=>{
  const p=start();p.board=cards('10s Js Qs Ks As')
  ;[20,20,7,8].forEach((paid,s)=>{const x=p.people[s];x.paid=paid;x.beans=p.starting[s]-paid;x.folded=s>1})
  settle(p,'平局');same(p.pots.length,1);same(p.pots[0].awards,[27,28,0,0]);check(p.people.every(x=>x.show&&x.rank?.label==='皇家同花顺'))
})
test('弃牌、比牌出局、未看牌的手牌在结算时亮出，翻牌前结束不额外发牌',()=>{
  for(const kind of ['three','texas'] as const){
    let p=newPoker(kind,1,0,Array(limits[kind].max).fill(1000),5,seeded(383))
    const original=p.people.map(x=>x.cards)
    if(kind==='three'){
      for(let i=0;i<8;i++)p=pokerStep(p,call)
      p=pokerStep(p,{type:'compare',target:5});check(p.people.some(x=>x.last==='比牌出局'))
    }
    while(p.street!=='done'){valid(p);p=pokerStep(p,{type:'fold'})}
    valid(p);same(p.board,[]);same(p.people.map(x=>x.cards),original)
    check(p.people.every(x=>x.show&&Boolean(x.rank)===(kind==='three')))
  }
})
test('换桌对未全下手牌弃牌，豆子账本结转、补充和记录上限',()=>{
  const p=leavePoker(take(start(),call));valid(p);check(p.people[0].folded)
  const initial:Session={serial:1,balances:p.starting,history:[],entries:[],dealer:0,table:null}
  let s=record(initial,{kind:'poker',p},['我','A','B','C'],true)
  same(s.entries[0].detail,'提前离桌');same(s.entries[0].balance,p.people[0].beans)
  s=replenish({...s,balances:[4,10,0,5000]},10);same(s.balances,[startingBeans,10,startingBeans,5000]);same(s.entries[0].delta,startingBeans-4)
  for(let i=0;i<110;i++)s=record(s,{kind:'poker',p},['我','A','B','C'])
  same(s.entries.length,100)
})
test('双人德州庄家兼小盲，翻牌前庄先行、翻牌后大盲先行，轮庄双方互换',()=>{
  for(const dealer of [0,1]){
    let p=newPoker('texas',2,dealer,[500,500],5,seeded(18))
    same(blinds(p),{small:dealer,big:1-dealer});same(p.current,dealer);same(p.people[dealer].bet,5);same(cost(p),5)
    p=take(p,call,checkOp);same(p.street,'flop');same(p.current,1-dealer)
    for(const phase of ['turn','river','done']){p=take(p,checkOp,checkOp);valid(p);same(p.street,phase);if(phase!=='done')same(p.current,1-dealer)}
    const short=newPoker('texas',1,dealer,[10,10],5,seeded(23));same(actions(short),[allin,{type:'fold'}]);valid(take(short,allin))
  }
})
test('二至九人逐座轮庄、最末席可操作，六人和九人多层边池，无人跟注的份额退回',()=>{
  for(const kind of ['three','texas'] as const){
    for(let amount=2;amount<=limits[kind].max;amount++)for(let dealer=0;dealer<amount;dealer++){
      let p=newPoker(kind,1,dealer,Array.from({length:amount},(_,s)=>50+50*s),5,seeded(600+amount+dealer))
      same(p.people.length,amount);same(p.current,kind==='three'?(dealer+1)%amount:amount===2?dealer:(dealer+3)%amount)
      same(p.pending.length,amount);valid(p)
      if(kind==='three'){
        for(let i=0;i<amount;i++)p=pokerStep(p,call)
        same(p.lap,2);same(actions(p).filter(x=>x.type==='compare').length,amount-1)
        valid(leavePoker(p))
      }else{
        const deepestLast=p.pending.at(-1)===amount-1
        for(let i=0;i<amount;i++){
          // When all others are all-in, the only player still holding more
          // chips can call but cannot make a new unopposed raise.
          const callOnly=deepestLast&&i===amount-1
          if(callOnly)check(!legalPoker(p,allin))
          p=pokerStep(p,callOnly?call:allin);valid(p)
        }
        same(p.street,'done');same(p.pots.map(t=>t.value),Array.from({length:amount-Number(deepestLast)},(_,i)=>50*(amount-i)))
        if(!deepestLast){same(p.pots[amount-1].title,'未跟注退回');same(p.pots[amount-1].winners,[amount-1])}
        for(const [i,pot] of p.pots.entries()){check(pot.winners.every(s=>s>=i));same(pot.awards.length,amount)}
      }
    }
    for(const amount of [1,limits[kind].max+1]){
      let rejected=false;try{newPoker(kind,1,0,Array(amount).fill(100))}catch{rejected=true}check(rejected)
    }
  }
})
test('人数切换保留其余座位的余额，离桌后全下的手牌继续结算',()=>{
  let p=newPoker('texas',1,3,[500,600,700,800,900,1000],5,seeded(100))
  same(p.current,0);p=pokerStep(p,allin);p=leavePoker(p);valid(p);check(!p.people[0].folded)
  const prior=[...p.starting,321,22,12]
  const saved=record({serial:1,balances:prior,history:[],entries:[],dealer:p.dealer,table:null},{kind:'poker',p},[],true)
  same(saved.balances.slice(6),[321,22,12]);same(saved.dealer,4)
  same(replenish(saved,40,2).balances.slice(6),[321,22,12]);same(replenish(saved,40,9).balances.slice(6),[321,10000,10000])
})
const count=Math.max(ROUNDS,300)
test(`炸金花、德州各 ${count} 局，人数轮换，核对 52 张牌、合法操作、底池、余额和隐藏牌`,()=>{
  const rng=seeded(594293)
  for (const kind of ['three','texas'] as const)for(let n=0;n<count;n++){
    const base=[1,5,10,20][n%4]
    const size=2+n%(limits[kind].max-1)
    const balances=Array.from({length:size},()=>n%5===0?base*2:n%3===0?10000:base*2+Math.floor(rng()*300))
    let p=newPoker(kind,n+1,Math.floor(rng()*size),balances,base,rng)
    let iterations=0
    while(p.street!=='done'){
      check(++iterations<300,'loop');valid(p)
      if(iterations%4===1){
        const data=JSON.parse(pokerPrompt(p).prompt.split('\n')[1])
        const own=p.people[p.current].seen
        same(data.人数,size);same(data.牌桌.length,size)
        for(const s of seatIds(p))same(!!data.牌桌[s].手牌,s===p.current&&own)
        check(!('pack'in data)&&!('burns'in data))
      }
      const moves=actions(p)
      const a=n%3===0?moves[Math.floor(rng()*moves.length)]:pokerBot(p,rng)
      check(legalPoker(p,a));p=pokerStep(p,a)
    }
    valid(p)
  }
})
if(EXHAUSTIVE)test('穷举全部 22,100 种三张牌与 2,598,960 种五张牌，逐项比对标准牌型数量',()=>{
  const pack=deck(seeded(1)),a=Array(6).fill(0),b=Array(10).fill(0)
  for(let i=0;i<50;i++)for(let j=i+1;j<51;j++)for(let k=j+1;k<52;k++){
    ++a[threeCard([pack[i],pack[j],pack[k]]).level]
    for(let l=k+1;l<51;l++)for(let m=l+1;m<52;m++)++b[holdem([pack[i],pack[j],pack[k],pack[l],pack[m]]).level]
  }
  same(a,[16440,3744,720,1096,48,52]);same(b,[1302540,1098240,123552,54912,10200,5108,3744,624,36,4])
})
console.log(`${passed} 组扑克与账本测试通过`)
