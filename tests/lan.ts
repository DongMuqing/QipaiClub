import {RoomCore,breakMs,checkSetup,dropMs,turnMs,type Command,type Setup,type Reply,type View} from '../src/lan/core'
import {defaultRules,modes,type Move} from '../src/game/types'
import {legalMoves, sameMove} from '../src/game/engine'
import {seeded,tileName} from '../src/game/tiles'
import {localMove} from '../src/game/bot'
import {actions,type Action} from '../src/poker/engine'
import {pokerBot} from '../src/poker/bot'
import {done} from '../src/lobby/session'

function check(v:unknown,message='断言失败'):asserts v {if(!v)throw new Error(message)}
function same(a:unknown,b:unknown){check(JSON.stringify(a)===JSON.stringify(b),`${JSON.stringify(a)} != ${JSON.stringify(b)}`)}
function test(title:string,fn:()=>void){fn();console.log('  ✓ '+title)}
const code='129050'
const key=(s:number)=>s.toString(16).padStart(32,'0')
const setup=(game:Setup['game']='mahjong',count=4,humans=count):Setup=>({game,count,humans,base:5,initial:8888,rounds:1,rules:{...defaultRules,base:5}})
const join=(r:RoomCore,n:number,other:Partial<Command>={})=>r.dispatch({op:'join',code,all:true,key:key(n),name:'玩家'+n,avatar:n,...other})
const call=(r:RoomCore,s:number,c:Command)=>r.dispatch({...c,key:key(s)},s===0)
const view=(r:Reply)=>{check(r.view&&!r.error,r.error||'缺少房间状态');return r.view}
function readyRoom(o:Setup){
  const r=new RoomCore(o,code,'房主',4)
  for(let i=1;i<o.humans;i++){
    same(view(join(r,i)).self,i);view(call(r,i,{op:'ready',value:true}))
  }
  view(call(r,0,{op:'start'}));return r
}
function move(r:RoomCore,a:Move|Action,s=r.current,turn=r.turn){return call(r,s,{op:'move',turn,move:a})}
const size=(a:number[])=>a.reduce((s,x)=>s+x,0)
function inspect(v:View,r:RoomCore){
  const t=v.table,n=r.setup.count,s=v.self
  check(!('secret' in v.members[0]))
  for(let i=1;i<r.setup.humans;i++)check(!JSON.stringify(v).includes(key(i)),'泄露了重连凭证')
  check(t,'对局缺失')
  if(t.kind==='mahjong'){
    const g=t.g;check(r.table?.kind==='mahjong')
    const raw=r.table.g
    same(g.dealer,(raw.dealer-s+4)%4);same(g.current,(raw.current-s+4)%4)
    same(g.players[0].hand,raw.players[s].hand);same(g.players[0].received,raw.players[s].received)
    check(g.wall.every(x=>x===-1));same(g.wall.length,raw.wall.length)
    if(s!==r.current||g.phase!=='play')same(g.drawn,null)
    if(g.claim){same(g.claim.offers.length,Number(s===r.current));if(g.claim.offers.length)same(g.claim.offers[0].seat,0)}
    for(const p of g.players.slice(1)){
      if(!done(t)&&!p.win)check(p.hand.every(x=>x===-1),'暗手可见')
      same(p.received,[]);same(p.sent,[]);same(p.passed,-1)
      if(g.phase==='missing')same(p.missing,null)
    }
    for(const l of g.logs){
      if(l.kind==='draw'&&l.seat!==0)same(l.tile,undefined)
      if(l.kind==='exchange'&&l.seat!==undefined){same(l.seat,0);same(l.text,'换入'+raw.players[s].received.map(tileName).join('、'))}
    }
  }else{
    const p=t.p;check(r.table?.kind==='poker')
    const raw=r.table.p
    same(p.dealer,(raw.dealer-s+n)%n);same(p.current,(raw.current-s+n)%n);same(p.pack,[]);same(p.burns,[])
    for(const [i,player] of p.people.entries()){
      const actual=raw.people[(i+s)%n];same(actual.beans,player.beans)
      if(!done(t)&&(i!==0||!actual.seen)){check(player.cards.every(c=>c===-1));same(player.rank,undefined)}
      else same(player.cards,actual.cards)
    }
    for(const l of p.logs)if(l.cards)check(l.cards.every(c=>p.board.includes(c)))
  }
}
test('房间号、权限、初始金额、断线续座、移除与房间人数限制',()=>{
  for(const o of [setup('texas',10),setup('three',9),setup('mahjong',3),setup('texas',2,1),{...setup(),initial:99},{...setup(),initial:1e6},{...setup(),initial:500.25}])check(checkSetup(o))
  for(const initial of [100,10000,999999])same(checkSetup({...setup('texas',9),initial}),'')
  const r=new RoomCore(setup('texas',9,3),code,'房主')
  check(join(r,1,{code:'999999'}).error);check(join(r,1,{all:false}).error);check(join(r,1,{key:'1'}).gone)
  const who=view(join(r,1,{avatar:199,name:'\u0001 一二三四五六七八九'}));same(who.self,1);same(who.members[1].name,'一二三四五六七八');same(who.members[1].portrait,1)
  same(view(join(r,1,{name:'不同名'})).members[1].name,who.members[1].name)
  check(call(r,1,{op:'start'}).error);check(call(r,1,{op:'kick',seat:2}).error);check(call(r,0,{op:'start'}).error)
  same(view(join(r,2)).self,2);check(join(r,3).error);check(call(r,0,{op:'kick',seat:0}).error)
  view(call(r,0,{op:'kick',seat:2}));check(call(r,2,{op:'sync'}).gone);check(call(r,0,{op:'kick',seat:2}).error)
  view(call(r,1,{op:'ready',value:true}));check(call(r,0,{op:'start'}).error)
  view(call(r,0,{op:'start',value:true}));check(join(r,3).error);check(call(r,0,{op:'kick',seat:1}).error)
  check(call(r,1,{op:'ready',value:false}).error);same(call(r,1,{op:'sync',rev:r.rev}),{ok:true})
  r.closed=true;check(call(r,1,{op:'sync'}).gone)
})
test('自定义底豆、封顶、大小盲和连续局数的边界校验',()=>{
  const mahjong=setup(),texas=setup('texas',2),three=setup('three',5)
  for(const rounds of [0,1.3,1000,-2,NaN])check(checkSetup({...mahjong,rounds}))
  for(const cap of [0,2.5,31,-1,NaN])check(checkSetup({...mahjong,rules:{...mahjong.rules,cap}}))
  for(const base of [0,1.3,8889,-5,NaN])check(checkSetup({...mahjong,base}))
  for(const bigBlind of [0,5,4,5.5,8889,NaN])check(checkSetup({...texas,bigBlind}))
  check(checkSetup({...three,initial:101,base:51}));same(checkSetup({...three,initial:101,base:50}),'')
  same(checkSetup({...texas,base:13,bigBlind:17,rounds:999}),'')
  same(checkSetup({...mahjong,base:7777,rules:{...defaultRules,cap:9}}),'')
})
test('连打期间房主可暂停、恢复、提前发牌，客席重连、掉线、退出不阻塞下一局',()=>{
  const r=readyRoom({...setup('texas',2),base:7,bigBlind:19,rounds:3,initial:101})
  const first=view(move(r,{type:'fold'}));same(first.seriesScores,[-7,7]);same(first.hand,1);check(first.between)
  check(call(r,1,{op:'pause',round:1,value:true}).error);check(call(r,1,{op:'next',round:1}).error)
  check(call(r,0,{op:'kick',seat:1}).error);check(call(r,1,{op:'ready',value:false}).error);check(call(r,0,{op:'start'}).error)
  const paused=view(call(r,0,{op:'pause',round:1,value:true}));check(paused.paused&&paused.timer<=breakMs&&paused.timer>0)
  r.tick(r.since+breakMs+500);same(r.round,1);same(view(join(r,1)).timer,paused.timer)
  const resumed=view(call(r,0,{op:'pause',round:1,value:false}));check(!resumed.paused)
  r.tick(Date.now()+breakMs+5);same(r.round,2);same(r.hand,2);same(r.dealer,1);same(r.current,1)
  check(r.table?.kind==='poker');same(r.table.p.starting,[94,108]);same(r.table.p.people.map(p=>p.paid),[19,7])
  check(call(r,0,{op:'next',round:1}).error);check(move(r,{type:'fold'},1,first.turn).error)
  const second=view(move(r,{type:'fold'}));same(second.seriesScores,[0,0]);check(second.between)
  check(call(r,0,{op:'pause',round:1,value:true}).error);check(call(r,0,{op:'next',round:1}).error)
  check(call(r,1,{op:'leave'}).gone);check(join(r,2).error);check(r.members[1].bot)
  const last=view(call(r,0,{op:'next',round:2}));same(last.hand,3);same(last.round,3);same(r.current,0)
  const final=view(move(r,{type:'fold'}));same(final.seriesScores,[-7,7]);check(!final.between);same(final.timer,0)
  r.tick(r.since+breakMs*2);same(r.round,3);check(r.members[1].empty);same(view(join(r,2)).table,null)
  view(call(r,2,{op:'ready',value:true}));const next=view(call(r,0,{op:'start'}))
  same(next.round,4);same(next.hand,1);same(next.seriesScores,[0,0]);same(next.scores,[-7,0]);check(!next.between)
})
test('麻将及两种扑克都能一次准备连打四局，空位、托管、余额补充和每场得分正确',()=>{
  for(const game of ['mahjong','three','texas'] as const){
    const config={...setup(game,4,3),base:13,initial:100,rounds:4,bigBlind:67,rules:{...defaultRules,base:13,cap:8}}
    const r=new RoomCore(config,code,'房主');view(join(r,1));view(call(r,1,{op:'ready',value:true}))
    view(call(r,0,{op:'start',value:true}));view(call(r,0,{op:'auto',value:true}));view(call(r,1,{op:'auto',value:true}))
    const total=[0,0,0,0]
    for(let n=1;n<=4;n++){
      const t=r.table!;check(!done(t));same(r.hand,n);check(r.members[1].auto);check(r.members[2].empty)
      const start=t.kind==='mahjong'?t.g.startingScores:t.p.starting
      if(t.kind==='mahjong'){same(t.g.rules.cap,8);same(t.g.rules.base,13)}
      else if(game==='texas'){same(t.p.bigBlind,67);check(start.every(x=>x>=67))}
      else same(t.p.price,13)
      for(let k=0;k<400&&!done(r.table);k++)r.tick(r.since+600)
      check(done(r.table));same(r.between,n<4);if(n<4)check(!join(r,3).view)
      r.bank.forEach((v,i)=>total[i]+=v-start[i]);same(r.seriesScores,total);same(size(total),0)
      if(n<4){check(r.members[1].ready);r.tick(r.since+breakMs-1);same(r.hand,n);r.tick(r.since+breakMs)}
    }
    check(!r.members[1].auto&&!r.members[1].ready);same(r.round,4);same(view(join(r,3)).table,null)
  }
})
test('过期操作、越权操作、混色或重复换牌、异常数据不能改变局面',()=>{
  const r=readyRoom(setup());check(r.table?.kind==='mahjong')
  const choice=legalMoves(r.table.g)[0],turn=r.turn
  check(move(r,choice,1).error);check(move(r,choice,0,turn-1).error)
  for(const bad of [{type:'exchange',tiles:[1,1,1]},{type:'exchange',tiles:[1,50,94]},{type:'exchange',tiles:'123'},{type:'exchange',tiles:[0,0,{}]},null,{type:'allin'}]){
    check(move(r,bad as Move).error);same(r.turn,turn)
  }
  view(move(r,choice));check(move(r,choice,0,turn).error);same(r.current,1)
  r.members[1].last=Date.now()-dropMs-1;r.since=Date.now()-1000;r.tick()
  check(!r.members[1].online);same(r.current,2)
  const back=view(join(r,1));check(back.members[1].online);same(back.self,1)
  r.since=Date.now()-turnMs-1;r.tick();same(r.table.g.phase,'missing');check(r.members[2].auto&&r.members[3].auto)
  view(call(r,2,{op:'auto',value:false}));check(!r.members[2].auto)
})
test('同时换牌、同时定缺使用各自的统一倒计时，先提交的选择保密且不能重复提交',()=>{
  const r=readyRoom(setup());check(r.table?.kind==='mahjong')
  const turn=r.turn,since=r.since,initialHands=r.table.g.players.map(p=>p.hand)
  const choices=r.table.g.players.map((_,s)=>{const v=r.snapshot(s);check(v.table?.kind==='mahjong');return legalMoves(v.table.g,0)[0]})
  for(const s of [3,1,2]){
    const reply=view(move(r,choices[s],s,turn));same(r.turn,turn);same(r.since,since);same(reply.turn,turn)
    check(move(r,choices[s],s,turn).error);same(r.table.g.players.map(p=>p.hand),initialHands)
    const guest=r.snapshot(0);inspect(guest,r);check(guest.table?.kind==='mahjong')
    same(guest.table.g.players[s].chosen,true);same(guest.table.g.direction,0)
    same(guest.table.g.players[s].sent,[]);check(guest.table.g.players.every(p=>p.received.length===0))
  }
  view(move(r,choices[0],0,turn));same(r.turn,turn+1);same(r.table.g.phase,'missing')
  const sinceMissing=r.since
  for(const s of [1,3,0]){
    const m={type:'missing',suit:s%3} as Move
    check(move(r,m,s,turn).error);view(move(r,m,s,turn+1));check(move(r,m,s,turn+1).error)
    same(r.turn,turn+1);same(r.since,sinceMissing)
    const wait=r.snapshot(2);inspect(wait,r);check(wait.table?.kind==='mahjong')
    same(wait.table.g.players.map(p=>p.missing),[null,null,null,null]);check(!wait.table.g.logs.some(l=>l.kind==='missing'))
  }
  const after=view(move(r,{type:'missing',suit:2},2,turn+1));same(r.turn,turn+2);same(r.current,0)
  check(after.table?.kind==='mahjong');same(after.table.g.phase,'play');same(after.table.g.players.map(p=>p.missing),[2,0,0,1])
  check(move(r,legalMoves(r.table.g)[0],3).error)
})
test('AI 补位无需等房主，先提交的真人在阶段超时后不会被托管',()=>{
  const r=readyRoom(setup('mahjong',4,2));check(r.table?.kind==='mahjong')
  const start=Date.now();r.tick(start+750);same(r.table.g.players.map(p=>p.sent.length),[0,0,3,3])
  view(move(r,legalMoves(r.table.g,1)[0],1));r.since=start-turnMs-5;r.tick()
  same(r.table.g.phase,'missing');same(r.members[0].auto,true);same(r.members[1].auto,false)
  r.tick(Date.now()+800);same(r.table.g.players.map(p=>p.missing===null),[false,true,false,false])
  view(move(r,{type:'missing',suit:0},1));same(r.table.g.phase,'play');same(r.current,0)
})
test('八人炸金花的比牌目标随座位旋转，未看牌时隐藏本人底牌',()=>{
  const r=readyRoom(setup('three',8))
  for(let n=0;n<8;n++){inspect(r.snapshot(r.current),r);view(move(r,{type:'call'}))}
  same(r.current,1);view(move(r,{type:'look'}));same(r.current,1)
  check(move(r,{type:'compare',target:0}).error);check(move(r,{type:'compare',target:8}).error)
  view(move(r,{type:'compare',target:7}));check(r.table?.kind==='poker')
  same(r.table.p.logs.find(l=>l.text==='比牌')?.target,0)
})
test('多人表情按各自视角定位，不改轮次、倒计时、分数或暗牌，也不会带到下一局',()=>{
  for(const o of [setup(),setup('three',8),setup('texas',9)]){
    const r=readyRoom(o),turn=r.turn,since=r.since,table=r.table,bank=[...r.bank]
    check(call(r,1,{op:'react',reaction:'fire',round:r.round-1}).error)
    check(call(r,1,{op:'react',reaction:'other',round:r.round} as unknown as Command).error)
    const a=view(call(r,0,{op:'react',reaction:'fire',round:r.round}));same(a.reactions[0]?.kind,'fire')
    check(call(r,0,{op:'react',reaction:'cry',round:r.round}).error)
    const b=view(call(r,1,{op:'react',reaction:'flowers',round:r.round,seat:2}))
    same(b.reactions[0]?.kind,'flowers');same(b.reactions[o.count-1]?.kind,'fire')
    for(let s=0;s<o.count;s++){
      const v=r.snapshot(s);inspect(v,r);same(v.reactions[(1+o.count-s)%o.count]?.kind,'flowers')
    }
    same(r.turn,turn);same(r.since,since);same(r.bank,bank);check(r.table===table)
    r.members[1].reaction!.time-=4000;same(r.snapshot(0).reactions[1],null)
    while(r.table&&!done(r.table))view(move(r,r.table.kind==='mahjong'?localMove(r.table.g):{type:'fold'}))
    for(let s=1;s<o.humans;s++)view(call(r,s,{op:'ready',value:true}))
    const next=view(call(r,0,{op:'start'}));check(next.reactions.every(x=>!x))
  }
})
test('中途退出由 AI 补位，新人不继承前一人的暗牌、余额和战绩',()=>{
  const r=readyRoom(setup('texas',2))
  check(call(r,1,{op:'leave'}).gone);check(r.members[1].bot);check(call(r,1,{op:'sync'}).gone)
  view(move(r,{type:'fold'}));check(r.members[1].empty);check(done(r.table))
  const next=view(join(r,3));same(next.self,1);same(next.table,null);same(next.bank[1],8888);same(next.scores[1],0)
  same(r.snapshot(0).lineup[1].name,'玩家1');same(next.members[1].name,'玩家3')
  view(call(r,3,{op:'ready',value:true}));view(call(r,0,{op:'start'}));same(r.round,2);same(r.current,1)
  check(r.table?.kind==='poker');same(r.table.p.dealer,1);same(r.table.p.starting,[8883,8888])
})
test('四种麻将、二至九人扑克的全部真人座位连续三局，验证视角、暗牌、合法动作、结算与轮庄',()=>{
  const rng=seeded(921442);const original=Math.random;Math.random=rng
  try{
    const cases:Setup[]=modes.map(mode=>({...setup(),rules:{...defaultRules,mode,exchange:mode!=='classic'}}))
    for(let n=2;n<=9;n++)for(const kind of ['three','texas'] as const)if(kind!=='three'||n<9)cases.push(setup(kind,n))
    for(const o of cases){
      const r=readyRoom(o)
      for(let round=1;round<=3;round++){
        if(round>1){
          for(let s=1;s<o.count;s++)view(call(r,s,{op:'ready',value:true}))
          view(call(r,0,{op:'start'}))
        }
        same(r.round,round)
        let step=0
        while(r.current>=0){
          check(++step<500)
          const actor=r.current,v=r.snapshot(actor),t=v.table;check(t)
          inspect(v,r);inspect(r.snapshot((actor+1)%o.count),r)
          if(t.kind==='mahjong'){
            same(t.g.current,0);const a=localMove(t.g);check(legalMoves(t.g).some(m=>sameMove(m,a)))
            view(move(r,a))
          }else{
            same(t.p.current,0);const a=pokerBot(t.p,rng);check(actions(t.p).some(m=>m.type===a.type))
            view(move(r,a))
          }
        }
        check(done(r.table));same(size(r.bank),8888*o.count);same(size(r.scores),0)
        for(let s=0;s<o.count;s++){inspect(r.snapshot(s),r);same(r.members[s].ready,s===0)}
      }
    }
  }finally{Math.random=original}
})

test('骰盅房间校验、版本协商、真人空位、并发摇骰、私密重连和提前开盅',()=>{
  const o={...setup('dice',6),diceCount:99,rounds:2}
  for(const diceCount of [0,1.5,NaN,100,undefined])check(checkSetup({...o,diceCount}))
  for(const count of [0,1,10,11.5])check(checkSetup({...o,count,humans:count}))
  check(checkSetup({...o,humans:3}));same(checkSetup(o),'')
  const r=new RoomCore(o,code,'房主')
  check(join(r,1).error);check(join(r,1,{dice:true,all:false}).error)
  for(let n=1;n<4;n++){
    view(join(r,n,{dice:true}));view(call(r,n,{op:'ready',value:true}))
  }
  const first=view(call(r,0,{op:'start'}))
  same(first.dice,{players:[0,1,2,3].map(seat=>({seat,rolled:false}))})
  check(first.table===null&&r.running&&!r.between);check(join(r,4,{dice:true}).error)
  check(call(r,0,{op:'next',round:1}).error);check(call(r,1,{op:'revealDice',round:0}).error)
  const one=view(call(r,1,{op:'rollDice',round:1,seat:3})).dice!
  same(one.mine?.length,99);same(one.players.map(v=>v.rolled),[false,true,false,false])
  check(call(r,1,{op:'rollDice',round:1}).error);same(r.snapshot(3).dice,{players:one.players})
  same(view(join(r,1,{dice:true})).dice,one)
  const two=view(call(r,2,{op:'rollDice',round:1})).dice!
  same(two.mine?.length,99);same(r.snapshot(0).dice,{players:two.players})
  check(call(r,2,{op:'leave'}).gone);same(r.snapshot(0).dice,{players:two.players})
  const revealed=view(call(r,3,{op:'revealDice',round:1,seat:0})).dice!
  same(revealed.result?.openedBy,3);same(revealed.mine,undefined);same(size(revealed.result!.counts),4*99)
  for(const [i,prior] of [one,two].entries()){
    const counts=[1,2,3,4,5,6].map(n=>prior.mine!.filter(x=>x===n).length)
    same(revealed.players[i+1].stats,{counts,total:size(prior.mine!)})
  }
  for(const s of [0,1,3])same(view(call(r,s,{op:'revealDice',round:1})).dice,revealed)
  check(r.running&&r.between);check(call(r,3,{op:'next',round:1}).error)
  r.tick(r.since+breakMs*10);same(r.round,1)
  const next=view(call(r,0,{op:'next',round:1}));same(next.hand,2);same(next.dice?.players.map(p=>p.seat),[0,1,3]);same(next.dice?.mine,undefined)
  check(call(r,1,{op:'revealDice',round:1}).error);check(call(r,3,{op:'rollDice',round:1}).error)
  const last=view(call(r,1,{op:'revealDice',round:2}))
  check(!last.between&&!r.running);same(size(last.dice!.result!.counts),297)
  check(last.dice!.players.every(p=>!p.rolled));same(last.bank,Array(6).fill(8888))
  const newcomer=view(join(r,7,{dice:true}));same(newcomer.dice,undefined);same(newcomer.lineup,[])
  check(call(r,7,{op:'revealDice',round:2}).error)
  const card=readyRoom(setup());check(call(card,0,{op:'rollDice',round:1}).error);check(call(card,0,{op:'revealDice',round:1}).error)
})
test('骰盅房间 2 至 9 人，最少一颗到满桌 891 颗，每人和全桌逐点核对',()=>{
  for(let count=2;count<=9;count++)for(const diceCount of [1,5,21,99]){
    const r=new RoomCore({...setup('dice',count),diceCount},code,'房主')
    for(let i=1;i<count;i++){
      view(join(r,i,{dice:true}));view(call(r,i,{op:'ready',value:true}))
    }
    view(call(r,0,{op:'start'}))
    const cups=r.members.map((_,s)=>view(call(r,s,{op:'rollDice',round:1})).dice!.mine!)
    const opened=view(call(r,count-1,{op:'revealDice',round:1})).dice!
    const stats=(values:number[])=>({counts:[1,2,3,4,5,6].map(n=>values.filter(x=>x===n).length),total:size(values)})
    same(opened.result,{openedBy:count-1,...stats(cups.flat())})
    for(let s=0;s<count;s++){
      same(opened.players[s].stats,stats(cups[s]));same(r.snapshot(s).dice,opened)
    }
  }
})
