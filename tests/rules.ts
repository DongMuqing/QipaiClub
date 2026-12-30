import { bestDiscard, chooseExchange, localMove, opening } from '../src/game/bot'
import { canAct, eligibleDiscards, legalMoves, newRound, step } from '../src/game/engine'
import { valueOf, waits } from '../src/game/scoring'
import { face, seats, seeded, suit, type Seat, type Suit } from '../src/game/tiles'
import { defaultRules, modes, variants, type Move, type Player, type Round } from '../src/game/types'
import { answerText, endpoint, gamePrompt, parseChoice, requestData, serviceError } from '../src/ai/client'
import type { Provider } from '../src/ai/providers'

declare const ROUNDS: number
let passed=0
function check(value: unknown, message='assertion failed'): asserts value {
  if (!value) throw new Error(message)
}
function equal(a:unknown,b:unknown){check(JSON.stringify(a)===JSON.stringify(b),`Expected ${JSON.stringify(b)} but received ${JSON.stringify(a)}`)}
function rejects(fn:()=>unknown) {
  let thrown = false
  try { fn() } catch { thrown=true }
  check(thrown,'expected an error')
}
function test(name:string,fn:()=>void) {fn(); console.log(`  ✓ ${name}`);passed++}
function kinds(s:string) {
  return [...s.matchAll(/(\d+)([mps])/g)].flatMap(match=>[...match[1]].map(x=>Number(x)-1+9*'mps'.indexOf(match[2])))
}
function tiles(spec:string) {
  const a=Array(27).fill(0)
  return kinds(spec).map(k=>4*k+a[k]++)
}
function player(hand:string,missing:Suit=2):Player {
  return {...newRound().players[0],missing,hand:tiles(hand)}
}
function score(spec:string,missing:Suit=2) {
  const p=player(spec,missing)
  return valueOf(p,p.hand,defaultRules)
}
function game(hands:string[],missing:Suit[]=[2,2,1,2],extraWall=''):Round {
  const g=newRound(defaultRules,1,0,[2000,2000,2000,2000],seeded(3))
  const a=Array(27).fill(0)
  function take(s:string) {return kinds(s).map(k=>{check(a[k]<4,`5th copy of ${k}`);return k*4+a[k]++})}
  for(const i of seats){
    g.players[i].missing=missing[i]
    g.players[i].hand=take(hands[i])
    equal(g.players[i].hand.length,i===0?14:13)
  }
  const wall=take(extraWall)
  const available=Array.from({length:108},(_,i)=>i).filter(t=>t%4>=a[face(t)])
  g.wall=wall.concat(available)
  g.drawn=g.players[0].hand[13]
  g.phase='play'
  g.logs=[]
  return g
}
function move(g:Round,type:Move['type'],kind?:number){
  const m=legalMoves(g).find(m=>m.type===type&&(kind===undefined||('tile'in m&&face(m.tile)===kind)))
  check(m,`Missing move ${type} during ${g.phase} at seat ${g.current}`)
  return step(g,m)
}
function validRound(g:Round) {
  const all=g.wall.concat(g.players.flatMap(p=>p.hand.concat(p.river,...p.melds.map(m=>m.tiles),...(p.wins||[]).filter(w=>w.self).map(w=>w.tile))))
  check(all.length===108 && new Set(all).size===108 && all.every(t=>t>=0 && t<108),'tile conservation')
  const sum=g.players.reduce((n,p)=>n+p.score,0)
  check(sum===g.startingScores.reduce((a,b)=>a+b,0),'score conservation')
  const ledger=g.startingScores.slice()
  for (const {amount,from,to} of g.ledger) {check(amount>0&&Number.isInteger(amount));ledger[from]-=amount;ledger[to]+=amount}
  for (const s of seats) {
    const p=g.players[s]
    check(p.score===ledger[s]&&p.score>=0,'incorrect ledger')
    if(p.wins?.length)check(g.rules.mode==='flow'&&g.winners.includes(s)&&!p.win)
    if(g.rules.mode==='self'&&p.win)check(p.win.self)
    check(!p.win||g.winners.includes(s),'unregistered winner')
    if (p.win) check(p.hand.every(t=>suit(t)!==p.missing),'won with a missing suit')
    const extra=p.win?p.win.self:['exchange','missing'].includes(g.phase)?g.dealer===s : g.phase==='claim'?g.claim!.rob&&g.claim!.from===s :g.phase==='play'&&g.current===s
    equal(p.hand.length+3*p.melds.length,extra?14:13)
    for (const m of p.melds) check(m.tiles.every(t=>face(t)===face(m.tiles[0])) && m.tiles.length===(m.type==='pong'?3:4))
  }
  check(new Set(g.winners).size===g.winners.length && g.winners.length<=(g.rules.mode==='flow'?4:3))
  check(g.phase==='finished'||!g.players[g.current].win,'finished player asked to act')
}

test('108 张、庄家多一张，换牌只能选择自己的三张同花色牌',()=>{
  const g=newRound(defaultRules,1,0,undefined,seeded(10))
  validRound(g);equal(g.wall.length,55)
  const p=g.players[0]
  const option=chooseExchange(p)
  const other=p.hand.find(t=>suit(t)!==suit(option[0]))!
  rejects(()=>step(g,{type:'exchange',tiles:[option[0],option[1],other]}))
  rejects(()=>step(g,{type:'exchange',tiles:[option[0],option[0],option[0]]}))
  rejects(()=>step(g,{type:'hu'}))
  const changed=step(g,{type:'exchange',tiles:option.reverse()})
  equal(g.current,0);equal(changed.current,1)
})
test('逆时针、对家、顺时针换牌与关闭换牌',()=>{
  for(const direction of [1,2,3]) {
    let g=newRound(defaultRules,1,3,undefined,seeded(direction))
    g.direction=direction
    while(g.phase==='exchange')g=step(g,localMove(g))
    for(const s of seats) equal(g.players[s].sent,g.players[(s+direction)%4].received)
    while(g.phase==='missing')g=step(g,localMove(g))
    validRound(g);check(g.players[3].hand.includes(g.drawn!))
  }
  equal(newRound({...defaultRules,exchange:false}).phase,'missing')
})
test('换牌与定缺均接受任意座位先选，24 种顺序不改变换牌结果和庄家',()=>{
  const permutations=(list:Seat[]):Seat[][]=>list.length?list.flatMap(s=>permutations(list.filter(i=>i!==s)).map(rest=>[s,...rest])):[[]]
  for(const exchange of [true,false]){
    const openingRound=newRound({...defaultRules,exchange},12,2,undefined,seeded(32))
    let expected:Round|undefined
    for(const sequence of permutations(seats)){
      let g=openingRound
      if(exchange)for(const [i,s] of sequence.entries()){
        check(canAct(g,s));const m=legalMoves(g,s)[0]
        g=step(g,m,s);validRound(g)
        if(i!==3){
          rejects(()=>step(g,m,s));equal(legalMoves(g,s),[])
          equal(g.phase,'exchange');equal(g.players.map(p=>p.hand),openingRound.players.map(p=>p.hand))
          check(g.players.every(p=>!p.received.length))
        }
      }
      for(const [i,s] of [...sequence].reverse().entries()){
        check(canAct(g,s));const m=legalMoves(g,s)[s%3]
        g=step(g,m,s);validRound(g)
        if(i!==3){equal(g.phase,'missing');rejects(()=>step(g,m,s));check(!g.logs.some(l=>l.kind==='missing'))}
      }
      equal(g.phase,'play');equal(g.current,2);equal(g.players.map(p=>p.missing),[0,1,2,0])
      rejects(()=>step(g,legalMoves(g)[0],3))
      if(expected)equal(g,expected);else expected=g
    }
  }
})
test('定缺优先、缺门不可胡，非法出牌不改变牌局',()=>{
  const p=player('123456789m12344p',0)
  equal(eligibleDiscards(p).length,9)
  check(!score('123456789m12344p',0))
  const g=opening();g.players[0].missing=0
  const before=JSON.stringify(g)
  rejects(()=>step(g,{type:'discard',tile:g.players[0].hand.find(t=>suit(t)===1)!}))
  equal(JSON.stringify(g),before)
  check(suit(bestDiscard(g).tile)===0)
})
test('平胡、清一色、七对、龙七对、带幺九、将对及封顶',()=>{
  equal(score('123456789m12344p')?.amount,10)
  check(!score('123456789m12345p'))
  equal(score('11123445678922m')?.fan,2)
  equal(score('11224466m337788p')?.fan,2)
  equal(score('11112233m446688p')?.fan,3)
  equal(score('123789m12378999p')?.fan,2)
  equal(score('222555m22255588p')?.fan,3)
  equal(score('11112233445566m')?.rawFan,5)
  equal(score('11112233445566m')?.amount,80)
  check(!score('11111234567899m'))
  check(!score('12345678m91234p1s'))
  const p=player('123456789m1234p')
  equal(waits(p,defaultRules).map(w=>face(w.tile)),[9,12])
})
test('自摸加底与加番、杠上花、海底捞月',()=>{
  const p=player('11123445678922m')
  equal(valueOf(p,p.hand,defaultRules,{self:true})?.amount,50)
  equal(valueOf(p,p.hand,{...defaultRules,selfDraw:'fan'},{self:true})?.amount,80)
  equal(valueOf(p,p.hand,defaultRules,{self:true,afterKong:true,last:true})?.amount,90)
})

const doubleHands=['35789m12233445p6m','12m123456789p66m','24m123456789s55m','33m7778899s1179p']
test('一炮双响优先于碰，出局者跳过，点炮者下局坐庄',()=>{
  let g=move(game(doubleHands),'discard',2)
  equal(g.current,1);g=move(g,'hu');equal(g.current,2);g=move(g,'hu')
  validRound(g);equal(g.winners,[1,2]);equal(g.current,3);equal(g.nextDealer,0)
  equal(g.ledger.map(t=>t.from),[0,0]);equal(g.players[3].melds.length,0)
})
test('一炮三响直接结束，三份计分都入账',()=>{
  const h=[...doubleHands]; h[3]='12m456789s22266s'
  let g=move(game(h,[2,2,1,1]),'discard',2)
  for(let i=0;i<3;i++)g=move(g,'hu')
  validRound(g);equal(g.ending,'three');equal(g.winners,[1,2,3]);equal(g.ledger.length,3)
})
test('过胡、碰牌后无摸牌、不能立即自摸',()=>{
  let g=move(game(doubleHands),'discard',2)
  g=move(g,'pass');g=move(g,'pass');g=move(g,'pong')
  validRound(g);equal(g.drawn,null);equal(g.players[0].river.length,0);equal(g.players[1].passed,0)
  check(legalMoves(g).every(m=>m.type==='discard'))
})
test('抢补杠保留原碰，不收杠费且支持多家胡',()=>{
  const h=[...doubleHands];h[0]='3333m778899m2244p';h[3]='56789s3444s1179p'
  let g=game(h)
  g.players[0].melds.push({type:'pong',from:3,tiles:g.players[0].hand.splice(0,3)})
  g=move(g,'addedKong');validRound(g);check(g.claim?.rob)
  g=move(g,'hu');g=move(g,'hu');validRound(g)
  equal(g.players[0].melds[0].type,'pong');check(g.players[1].win?.patterns.includes('抢杠胡'))
  equal(g.ledger.length,2);check(!g.ledger.some(item=>item.kong))
})
test('暗杠收费、杠上炮与呼叫转移，赢家不再付款',()=>{
  const h=[...doubleHands];h[0]='9999m122334456p6m'
  let g=game(h,[2,2,1,2],'3m')
  g=move(g,'concealedKong');validRound(g);equal(g.players[0].score,2060)
  g=move(g,'discard',2);g=move(g,'hu');g=move(g,'hu');validRound(g)
  equal(g.ledger.filter(i=>i.reason==='呼叫转移').map(i=>i.amount),[30,30]);equal(g.players[0].score,1960)
  check(g.players[2].win?.patterns.includes('杠上炮'))
})
test('直杠只向点杠者收费，补牌后可继续出牌',()=>{
  const h=[...doubleHands];h[3]='333m7778899s179p'
  let g=move(game(h),'discard',2)
  g=move(g,'pass');g=move(g,'pass');g=move(g,'openKong');validRound(g)
  equal(g.players.map(p=>p.score),[1980,2000,2000,2020]);equal(g.current,3);check(g.drawn!==null)
})

test('摸完最后一张后按听牌判定查大叫，花猪赔各家并退税',()=>{
  let g=game(doubleHands)
  g.players[0].river.push(...g.wall.splice(0))
  g.players[1].score-=10;g.players[3].score+=10
  g.ledger.push({from:1,to:3,amount:10,reason:'补杠',kong:1})
  g=move(g,'discard',2)
  while(g.phase==='claim')g=move(g,'pass')
  validRound(g)
  equal(g.ending,'wall')
  equal(g.players.map(p=>p.flowerPig),[false,false,false,true])
  equal(g.players.map(p=>p.ready),[false,true,true,false])
  equal(g.ledger.filter(i=>i.reason==='查花猪').map(i=>i.amount),[80,80,80])
  equal(g.ledger.filter(i=>i.reason==='查大叫').map(i=>i.to),[1,2])
  equal(g.ledger.filter(i=>i.reason==='退税').map(i=>i.amount),[10])
  equal(g.players.map(p=>p.score),[2060,2090,2090,1760])
})

test('供应商请求只含可见信息，选项去重，拒绝越界和非法返回',()=>{
  const g=opening()
  const {prompt,options}=gamePrompt(g)
  const context=JSON.parse(prompt.split('\n')[1])
  equal(context.牌桌.filter((p: {手牌?:unknown})=>p.手牌).length,1)
  check(options.length<g.players[0].hand.length)
  equal(parseChoice('```json\n{"choice": 1}\n```',2),1)
  rejects(()=>parseChoice('{"choice":2}',2));rejects(()=>parseChoice('胡',2))
  const p:Provider={id:'unit',model:'test',kind:'openai',name:'AI',enabled:true,remembered:false,protocol:'openai',url:'https://example.org/v1/'}
  equal(endpoint(p),'https://example.org/v1/chat/completions')
  equal(endpoint({...p,url:endpoint(p)}),endpoint(p))
  rejects(()=>endpoint({...p,url:'http://example.org/v1'}));rejects(()=>endpoint({...p,url:'https://example.org?key=bad'}))
  const r=requestData({...p,protocol:'gemini'},prompt,'fake-test')
  check(!r.url.includes('fake-test')&&!r.body.includes('fake-test'));equal(r.headers['x-goog-api-key'],'fake-test')
})

test('经典川麻支持一炮双响，自摸专场禁止点炮',()=>{
  const a=game(doubleHands);a.rules.mode='classic'
  let g=move(a,'discard',2)
  g=move(g,'hu');g=move(g,'hu');validRound(g);equal(g.ending,'first');equal(g.winners,[1,2]);check(g.wall.length>0)
  const b=game(doubleHands);b.rules.mode='self'
  g=move(b,'discard',2)
  check(!g.claim?.offers.some(o=>o.choices.some(m=>m.type==='hu')))
})
test('血流成河允许重复胡，首次胡后锁定听口，点炮仅扣可用豆子',()=>{
  const a=game(doubleHands);a.rules.mode='flow';a.players[0].score=1;a.startingScores[0]=1
  const next=a.wall.findIndex(t=>face(t)===2)
  check(next>=0);a.wall.push(...a.wall.splice(next,1))
  let g=move(a,'discard',2)
  g=move(g,'hu');g=move(g,'hu');validRound(g)
  equal(g.players[0].score,0);equal(g.current,1);equal(g.players[1].wins?.length,1)
  equal(legalMoves(g).map(m=>m.type),['hu','discard']);const prior=g.players[1].hand.slice(0,-1).sort((a,b)=>a-b)
  g=move(g,'hu');validRound(g);equal(g.players[1].wins?.length,2);equal(g.players[1].hand,prior)
  equal(g.winners,[1,2]);equal(g.phase,'play')
})
test('中转地址去重、模型列表、Responses、流式文本、鉴权及错误脱敏',()=>{
  const p:Provider={kind:'custom',url:'https://relay.example.com/v1/chat/completions/',protocol:'openai',model:'test-model',id:'test',name:'test',enabled:true,remembered:false}
  const key='test-credential'
  equal(endpoint(p),'https://relay.example.com/v1/chat/completions')
  equal(endpoint({...p,url:'https://relay.example.com'},true),'https://relay.example.com/v1/models')
  const list=requestData(p,'',' Bearer '+key+' ',true)
  equal(list.method,'GET');equal(list.body,'');equal(list.headers.Authorization,'Bearer '+key)
  const r=requestData({...p,protocol:'responses'},'test',key)
  equal(r.url,'https://relay.example.com/v1/responses');equal(JSON.parse(r.body).input,'test')
  equal(parseChoice(answerText(JSON.stringify({output:[{content:[{text:'{"choice":2}'}]}]})),4),2)
  equal(parseChoice(answerText('data: {"choices":[{"delta":{"content":"{choice:"}}]}\n\ndata: {"choices":[{"delta":{"content":"1}"}}]}\n\ndata: [DONE]'),3),1)
  for(const status of [401,403,404,429,500,502])check(!serviceError(status,'test'+key).message.includes(key))
  rejects(()=>endpoint({...p,url:'http://example.org/v1'}));rejects(()=>endpoint({...p,url:'https://example.org/v1?key='+key}))
  rejects(()=>requestData(p,'','x\nX-Other: y'))
})
test('xAI 与自定义 Grok 中转按合法操作约束输出，兼容流式、双重编码和纯数字',()=>{
  const p:Provider={kind:'custom',url:'https://relay.example.com/v1',protocol:'openai',model:'grok-4.7',id:'x',name:'x',enabled:true,remembered:false}
  const body=(v:Partial<Provider>)=>JSON.parse(requestData({...p,...v},'test','dummy',false,3).body)
  equal(body({}).response_format.json_schema.schema.properties.choice.enum,[0,1,2])
  equal(body({protocol:'responses'}).text.format.schema.properties.choice.enum,[0,1,2])
  equal(body({numberOnly:true}).response_format,undefined)
  equal(body({model:'other'}).response_format,undefined)
  equal(body({kind:'xai',model:'alias'}).response_format.type,'json_schema')
  const read=(d:unknown)=>parseChoice(answerText(JSON.stringify(d)),3)
  const message=(content:unknown)=>({choices:[{index:0,message:{content,reasoning_content:'{"choice":0}'}}]})
  for(const text of ['**２**','<think>{"choice":1}</think>\n`2`','```json\n｛“choice”：“２”｝\n```','{\\"choice\\":2}',JSON.stringify('{"choice":2}'),'操作编号：2','我选择编号 2。','Choice: 2','\\boxed{2}','<answer>2</answer>'])equal(read(message(text)),2)
  equal(read({data:message({choice:2})}),2)
  equal(read({choices:[{index:0,message:{content:null,parsed:{choice:2}}}]}),2)
  equal(read({output:[{type:'reasoning',text:'{"choice":1}'},{type:'message',content:[{type:'output_text',text:{value:'2'}}]}]}),2)
  equal(read(message([{type:'thinking',text:'1'},{type:'text',text:'2'}])),2)
  equal(read({candidates:[{content:{parts:[{thought:true,text:'1'},{text:'2'}]}}]}),2)
  const stream=(...items:unknown[])=>parseChoice(answerText(items.map(d=>'data: '+JSON.stringify(d)+'\r\n\r\n').join('')+'data: [DONE]'),3)
  equal(stream({choices:[{delta:{reasoning_content:'1'}}]},{choices:[{delta:{content:'{"choice":'}}]},{choices:[{delta:{content:'2}'}}]}),2)
  equal(stream({type:'response.output_text.delta',delta:'2'},{type:'response.output_text.done',text:'2'},{type:'response.completed',response:{output_text:'2'}}),2)
  for(const bad of ['-1','3','1.2','{"choice":3}','{"choice":-1}','{"choice":1.2}','{"choice":true}','{"choice":null}','{"choice":1,"index":2}','{"choice":1} {"choice":2}','<think>1','<think>1</think>','Grok 4.7','已投入 2 豆','有 2 个选项','0 或 1','2万',''])rejects(()=>read(message(bad)))
  rejects(()=>read({choices:[{index:0,message:{content:null,reasoning_content:'{"choice":2}'}}]}))
  rejects(()=>read({choices:[{finish_reason:'length',message:{content:'1'}}]}))
  rejects(()=>read({choices:[{message:{refusal:'拒绝',content:'1'}}]}))
  rejects(()=>read({error:{message:'{"choice":1}'}}))
})
const totals: Record<string,number>={}
const mark=(name:string)=>{totals[name]=(totals[name]||0)+1}
test(`${ROUNDS} 局含随机决策的全局验证`,()=>{
  for (let seed=0;seed<ROUNDS;seed++) {
    const rng=seeded(seed+225)
    const mode=modes[seed%4]
    const balances=seed%9===0?[1,6,19,49]:undefined
    let g=newRound({...defaultRules,mode,exchange:seed%5!==0?variants[mode].exchange:!variants[mode].exchange, selfDraw:seed%7>3?'base':'fan',base:[1,5,10,20][Math.floor(seed/4)%4],cap:3+Math.floor(seed/12)%4},seed+1,seat(Math.floor(seed/7)),balances,rng)
    let n=0
    while(g.phase!=='finished') {
      validRound(g);check(++n<350,'loop')
      const moves=legalMoves(g)
      check(moves.length)
      if(g.rules.mode==='flow'&&g.players[g.current].wins?.length)check(moves.every(m=>m.type==='hu'||m.type==='pass'||m.type==='discard'&&m.tile===g.drawn))
      if(g.rules.mode==='self'&&g.phase==='claim')check(!moves.some(m=>m.type==='hu'))
      const m=seed%7===0 || (seed%3===0 && rng()<.2) ? moves[Math.floor(rng()*moves.length)] : localMove(g)
      mark(m.type)
      const last=g.players.map(p=>p.win?p.score:null)
      g=step(g,m)
      if(g.phase as string!=='finished')for (const s of seats) if(last[s]!==null) equal(last[s],g.players[s].score)
    }
    validRound(g)
    if(mode==='flow'){equal(g.ending,'wall');equal(g.wall.length,0);if(g.players.some(p=>(p.wins?.length||0)>1))mark('重复胡牌')}
    if(mode==='classic')equal(g.ending,g.winners.length?'first':'wall')
    mark(g.ending!)
    for(const item of g.ledger) if(['查花猪','查大叫','退税','呼叫转移'].includes(item.reason)) mark(item.reason)
  }
})
function seat(n:number):Seat {return (n%4) as Seat}
console.log(passed+' 组测试通过',totals)
