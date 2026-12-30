import {localMove} from '../game/bot'
import {canAct,choosing,hasChosen,legalMoves,newRound,step} from '../game/engine'
import {modes, type Move,type Round,type Rules} from '../game/types'
import {seats,tileName,type Seat} from '../game/tiles'
import {beanTotals,done,type Table,type Game} from '../lobby/session'
import type {Action,Poker} from '../poker/engine'
import {localNames,portraitNames} from '../ai/providers'
import {reactionDuration,reactionKinds,type Reaction,type ReactionKind} from '../reactions'
import {maxRounds,minimumBalance,stakeError,whole} from '../game/stakes'
import {DiceRound,maxDicePlayers,type DiceView} from '../dice/round'
import {maxDice,minDice,validCount} from '../dice/roll'

const poker=ALL_GAMES?require('../poker/engine') as typeof import('../poker/engine'):null
const bots=ALL_GAMES?require('../poker/bot') as typeof import('../poker/bot'):null
export type RoomGame=Game|'dice'
export type Setup={game:RoomGame;count:number;humans:number;initial:number;base:number;bigBlind?:number;rules:Rules;rounds:number;diceCount?:number}
export type PlayerInfo={name:string;portrait:number;ready:boolean;online:boolean;bot:boolean;auto:boolean;empty:boolean}
type Member=PlayerInfo&{secret:string;last:number;played:number;reaction?:{kind:ReactionKind;id:number;time:number}}
type Participant=Pick<PlayerInfo,'name'|'bot'|'portrait'>
export type Op='join'|'sync'|'ready'|'move'|'auto'|'leave'|'kick'|'start'|'react'|'next'|'pause'|'rollDice'|'revealDice'
export interface Command {op:Op;key?:string;code?:string;name?:string;avatar?:number;all?:boolean;dice?:boolean;rev?:number;move?:Move|Action;value?:boolean;seat?:number;turn?:number;reaction?:ReactionKind;round?:number}
export type View={rev:number;turn:number;self:number;members:PlayerInfo[];lineup:Participant[];bank:number[];scores:number[];setup:Setup;round:number;table:Table|null;timer:number;note:string;reactions:(Reaction|null)[];
  hand:number;seriesScores:number[];between:boolean;paused:boolean;dice?:DiceView}
export type Reply={error?:string;view?:View;ok?:boolean;gone?:boolean}
const rotate=<T>(array:T[],first:number)=>[...array.slice(first),...array.slice(0,first)]
const masked=(cards:number[])=>Array(cards.length).fill(-1) as number[]
// Views are new objects. The hidden deck and seat secrets never enter a guest payload.
export function pokerView(p:Poker,self:number):Poker{
  const at=(n:number)=>(n-self+p.people.length)%p.people.length
  const people=rotate(p.people,self).map((x,i)=>{
    const visible=p.street==='done'||(i===0&&x.seen)
    return {...x,cards:visible?x.cards:masked(x.cards),rank:visible?x.rank:undefined}
  })
  return {...p,people,dealer:at(p.dealer),current:at(p.current),starting:rotate(p.starting,self),pack:[],burns:[],pending:p.pending.map(at),
    pots:p.pots.map(x=>({...x,winners:x.winners.map(at),awards:rotate(x.awards,self)})),
    logs:p.logs.map(l=>({...l,seat:l.seat===undefined?undefined:at(l.seat),target:l.target===undefined?undefined:at(l.target)}))}
}
export function mahjongView(g:Round,self:number):Round {
  const at=(n:number)=>(n-self+4)%4 as Seat
  const end=g.phase==='finished'
  const players=rotate(g.players,self).map((p,i)=>{
    const own=i===0
    return {...p,hand:own||p.win||end?p.hand:masked(p.hand),sent:own?p.sent:[],received:own?p.received:[],
      chosen:hasChosen(g,((i+self)%4) as Seat),
      missing:own||g.phase!=='missing'?p.missing:null,passed:own?p.passed:-1,
      melds:p.melds.map(m=>({...m,from:at(m.from)})),win:p.win?{...p.win,from:at(p.win.from)}:null,
      wins:p.wins?.map(w=>({...w,from:at(w.from)}))}
  })
  const claim=g.claim?{...g.claim,from:at(g.claim.from),offers:g.current===self?[{seat:0 as Seat,choices:legalMoves(g)}]:[]}:null
  const logs=g.logs.map(l=>l.kind==='exchange'&&l.seat!==undefined?
    {kind:l.kind,seat:0 as Seat,text:`换入${g.players[self].received.map(tileName).join('、')}`}:
    {...l,seat:l.seat===undefined?undefined:at(l.seat),tile:l.kind==='draw'&&l.seat!==self?undefined:l.tile})
  return {...g,players,claim,logs,wall:masked(g.wall),drawn:g.current===self&&g.phase==='play'?g.drawn:null,
    direction:g.phase==='exchange'?0:g.direction,dealer:at(g.dealer),nextDealer:at(g.nextDealer),current:at(g.current),
    winners:g.winners.map(at),startingScores:rotate(g.startingScores,self),discard:g.discard?{...g.discard,seat:at(g.discard.seat)}:null,
    ledger:g.ledger.map(x=>({...x,from:at(x.from),to:at(x.to)}))}
}
export function checkSetup(o:Setup){
  if(!whole(o.rounds,1,maxRounds))return `连续局数请输入 1～${maxRounds} 的整数`
  if(ALL_GAMES&&o.game==='dice'){
    if(!whole(o.count,2,maxDicePlayers)||o.humans!==o.count)return `骰盅房间限 2～${maxDicePlayers} 位真人`
    return validCount(o.diceCount??0)?'':`每人骰子请输入 ${minDice}～${maxDice} 的整数`
  }
  if(o.game==='dice')return '此版本不支持骰盅房间'
  const isMahjong=o.game==='mahjong'
  const max=isMahjong?4:poker?.limits[o.game as 'texas'|'three']?.max
  if(!max||!Number.isInteger(o.count)||o.count>max||o.count<(isMahjong?4:2))return '请选择有效的牌桌人数'
  if(!Number.isInteger(o.humans)||o.humans<2||o.humans>o.count)return '真人席位须在 2 人和牌桌总人数之间'
  if(!o.rules||!modes.includes(o.rules.mode)||!['base','fan'].includes(o.rules.selfDraw)||
    [o.rules.exchange,o.rules.transfer,o.rules.settleDraw].some(v=>typeof v!=='boolean'))return '请核对麻将规则'
  if(!Number.isInteger(o.initial)||o.initial<100||o.initial>999999)return '初始金币请输入 100 至 999,999 的整数'
  return stakeError(o.game,o.base,o.initial,o.rules.cap,o.bigBlind)
}
export const playerName=(value:unknown,fallback:string)=>typeof value==='string'?Array.from(value.replace(/[\x00-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g,'').trim()).slice(0,8).join('')||fallback:fallback
const checkPortrait=(n:number|undefined,fallback:number)=>Number.isInteger(n)&&n!>=0&&n!<9?n!:fallback
function member(s:number,bot:boolean,empty=false):Member{
  return {name:empty?'等待加入':localNames[s],portrait:s,bot,empty,auto:false,ready:bot||s===0,online:!empty,secret:'',last:Date.now(),played:0}
}
const fail=(error:string,gone=false):Reply=>({error,gone})
export const turnMs=90000
export const dropMs=18000
export const breakMs=12000
export class RoomCore {
  readonly members:Member[]
  private lineup:Participant[]=[]
  private dice?:DiceRound
  private diceBreak=false
  table:Table|null=null
  bank:number[]
  scores:number[]
  seriesScores:number[]
  // `round` never repeats within a room. `hand` counts only this series.
  hand=0
  private nextAt:number|null=null
  private pausedFor:number|null=null
  get between(){return this.diceBreak||this.nextAt!==null}
  get running(){return this.between||this.current>=0||!!this.dice&&!this.dice.opened}
  round=0
  rev=1
  turn=0
  since=Date.now()
  dealer=0
  note=''
  closed=false
  constructor(public readonly setup:Setup,public readonly code:string,host:string,avatar=0){
    const issue=checkSetup(setup);if(issue)throw new Error(issue)
    this.members=Array.from({length:setup.count},(_,i)=>member(i,i>=setup.humans,i>0&&i<setup.humans))
    this.members[0].name=playerName(host,'房主');this.members[0].portrait=checkPortrait(avatar,0)
    this.assignPortraits()
    this.bank=this.members.map(()=>setup.initial);this.scores=this.members.map(()=>0)
    this.seriesScores=[...this.scores]
  }
  private assignPortraits(){
    const taken=new Set(this.members.filter(m=>!m.empty&&!m.bot).map(m=>m.portrait))
    for(const [i,m] of this.members.entries())if(m.empty||m.bot){
      m.portrait=taken.has(i)?portraitNames.findIndex((_,n)=>!taken.has(n)):i
      if(m.bot)m.name=portraitNames[m.portrait]
      taken.add(m.portrait)
    }
  }
  get current(){return !this.table||done(this.table)?-1:this.table.kind==='mahjong'?this.table.g.current:this.table.p.current}
  snapshot(self:number):View{
    // A replacement gets a fresh stake and no view of the previous player's
    // private cards. Remaining players keep the original names on the result.
    const participant=this.members[self].played===this.round
    const src=participant?this.table:null
    const dice=participant?this.dice?.view(self):undefined
    const table:Table|null=src===null?null:src.kind==='poker'?{kind:'poker',p:pokerView(src.p,self)}:{kind:'mahjong',g:mahjongView(src.g,self)}
    const members=this.members.map(({name,portrait,ready,online,bot,auto,empty})=>({name,portrait,ready,online,bot,auto,empty}))
    const now=Date.now()
    const reactions=src||dice?rotate(this.members,self).map(({reaction:r})=>{
      if(!r||now-r.time>=reactionDuration)return null
      return {kind:r.kind,id:r.id,remaining:Math.min(reactionDuration,reactionDuration-(now-r.time))}
    }):[]
    return {rev:this.rev,turn:this.turn,self,members,reactions,lineup:src||dice?this.lineup:[],setup:this.setup,round:this.round,table,dice,bank:[...this.bank],scores:[...this.scores],note:this.note,
        hand:this.hand,seriesScores:[...this.seriesScores],between:this.between,paused:this.pausedFor!==null,
        timer:this.nextAt!==null?(this.pausedFor??Math.max(0,this.nextAt-now)):this.current<0?0:Math.max(0,this.since+turnMs-now)}
  }
  // The local host always uses a separate in-process entry. Guests can never claim the host seat.
  dispatch(c:Command,host=false):Reply {
    if(this.closed)return fail('房间已解散',true)
    if(!c||typeof c.op!=='string')return fail('无法识别请求')
    let s=0
    if(!host){
      if(typeof c.key!=='string'||!/^[0-9a-f]{32}$/.test(c.key))return fail('连接凭证无效',true)
      s=this.members.findIndex((m,i)=>i>0&&m.secret===c.key)
      if(c.op==='join'){
        if(c.code!==this.code)return fail('房间号不正确，请核对邀请链接')
        if(this.setup.game==='dice'&&!c.dice)return fail('请升级棋牌小馆至 3.3 或在浏览器打开邀请链接加入骰盅房间')
        if(this.setup.game!=='mahjong'&&c.all!==true)return fail('请用「棋牌小馆」或在浏览器中打开邀请链接加入该房间')
        if(s<0){
          if(this.running)return fail('本场正在进行，请等本场结束后再加入')
          s=this.members.findIndex(m=>m.empty)
          if(s<0)return fail('真人席位已满')
          const name=playerName(c.name,'牌友'+(s+1))
          this.members[s]={...member(s,false),secret:c.key,name,portrait:checkPortrait(c.avatar,this.members[s].portrait)}
          this.assignPortraits()
          this.bank[s]=this.setup.initial;this.scores[s]=0
          this.rev++
        }
      }
      if(s<1)return fail('座位已失效，请重新加入房间',true)
    }
    const m=this.members[s]
    m.last=Date.now()
    if(!m.online){m.online=true;this.rev++}
    switch(c.op){
      case 'sync': if(c.rev===this.rev)return {ok:true};break
      case 'join':break
      case 'react':{
        if(!this.table&&!this.dice||m.played!==this.round||c.round!==this.round||!c.reaction||!reactionKinds.includes(c.reaction))return fail('当前不能发送该表情')
        if(m.reaction&&Date.now()-m.reaction.time<650)return fail('发送太快，请稍后再试')
        m.reaction={kind:c.reaction,id:++this.rev,time:Date.now()};break
      }
      case 'auto':
        if(this.current<0||typeof c.value!=='boolean')return fail('当前无法修改托管状态')
        m.auto=c.value;this.rev++;break
      case 'ready':
        if(this.running||!s||typeof c.value!=='boolean')return fail('当前不能修改准备状态')
        m.ready=c.value;this.rev++;break
      case 'kick':
        if(!host||!Number.isInteger(c.seat)||!c.seat||this.running||!this.members[c.seat]||this.members[c.seat].bot||this.members[c.seat].empty)return fail('无法移除此座位')
        this.members[c.seat]=member(c.seat,false,true);this.assignPortraits();this.rev++;break
      case 'leave':
        if(!s)return fail('请使用解散房间')
        if(this.setup.game==='dice'){
          this.members[s]=member(s,false,true)
          if(this.diceBreak&&this.members.filter(m=>!m.empty).length<2)this.diceBreak=false
          this.assignPortraits();this.rev++;return {ok:true,gone:true}
        }
        this.members[s]=member(s,this.running,!this.running)
        if(this.running){this.members[s].name=m.name+'·代打';this.members[s].portrait=m.portrait}
        else this.assignPortraits()
        this.rev++;return {ok:true,gone:true}
      case 'start':{
        if(!host||this.running)return fail('仅房主可以在等待时开局')
        const humans=this.members.filter(v=>!v.bot&&!v.empty)
        if(humans.length<2)return fail('请至少邀请一位朋友加入')
        if(humans.some(v=>!v.online||!v.ready))return fail('还有牌友未准备好')
        if(this.setup.game!=='dice'&&!c.value&&this.members.some(v=>v.empty))return fail('还有空位，可选择由 AI 补齐')
        this.deal(false);break
      }
      case 'rollDice':case 'revealDice':{
        if(!this.dice||c.round!==this.round||m.played!==this.round)return fail('本局已变化，请查看当前骰盅')
        if(this.dice.opened)break // Concurrent opens all see the same result.
        if(c.op==='rollDice'){
          if(!this.dice.roll(s))return fail('本局已经摇过了')
        }else{
          if(!this.dice.open(s))return fail('仅本局玩家可以开盅')
          this.diceBreak=this.hand<this.setup.rounds&&this.members.some((p,i)=>i>0&&!p.empty)
          if(!this.diceBreak)this.members.forEach((p,i)=>{if(i)p.ready=false})
        }
        this.rev++;break
      }
      case 'pause':case 'next':{
        if(!host||!this.between||c.round!==this.round)return fail('仅房主可在本局结算时控制连打')
        if(c.op==='next'){this.deal(true);break}
        if(this.nextAt===null)return fail('当前没有倒计时')
        if(typeof c.value!=='boolean')return fail('请核对暂停状态')
        if(c.value&&this.pausedFor===null)this.pausedFor=Math.max(0,this.nextAt-Date.now())
        else if(!c.value&&this.pausedFor!==null){this.nextAt=Date.now()+this.pausedFor;this.pausedFor=null}
        this.rev++;break
      }
      case 'move':{
        if(!this.table||c.turn!==this.turn||!c.move||typeof c.move.type!=='string'||m.auto)return fail('局面已变化，请按当前提示出牌')
        if(this.table.kind==='mahjong'?!canAct(this.table.g,s as Seat):this.current!==s)return fail('你已确认或尚未轮到你操作')
        const a=c.move
        if(a.type==='compare'){
          if(!Number.isInteger(a.target)||a.target<1||a.target>=this.setup.count)return fail('比牌座位无效')
          return this.play({type:'compare',target:(a.target+s)%this.setup.count},s)
        }
        return this.play(a,s)
      }
      default:return fail('不支持的房间操作')
    }
    return {view:this.snapshot(s)}
  }
  private deal(continuing:boolean){
    const {count,initial,rules,game,base,bigBlind}=this.setup
    const hand=continuing?this.hand+1:1
    if(game==='dice'){
      const seats=this.members.flatMap((m,i)=>m.empty?[]:[i])
      this.dice=new DiceRound(seats,this.setup.diceCount!)
      this.diceBreak=false;this.round++;this.hand=hand;this.turn++;this.rev++
      this.lineup=this.members.map(({name,portrait})=>({name,portrait,bot:false}))
      for(const seat of seats){this.members[seat].played=this.round;delete this.members[seat].reaction}
      return
    }
    const minimum=minimumBalance(game,base,initial,bigBlind)
    const low=this.bank.map((b,i)=>b<minimum?i:-1).filter(i=>i>=0)
    this.note=low.length?`${low.map(i=>this.members[i].name).join('、')} 余额不足，已补至 ${initial} 豆`:''
    const balances=this.bank.map(b=>b<minimum?initial:b)
    const next:Table=game==='mahjong'?{kind:'mahjong',g:newRound({...rules,base},hand,(this.dealer%4) as Seat,balances)}:
      {kind:'poker',p:poker!.newPoker(game,hand,this.dealer%count,balances,base,undefined,bigBlind)}
    if(!continuing){this.assignPortraits();this.seriesScores=this.members.map(()=>0)}
    this.round++;this.hand=hand;this.nextAt=null;this.pausedFor=null
    this.lineup=this.members.map((m,i)=>{
      m.played=this.round;delete m.reaction
      return {name:m.empty?'AI '+(i+1):m.name,portrait:m.portrait,bot:m.bot||m.empty}
    })
    this.setTable(next)
  }
  private play(a:Move|Action,seat:number):Reply{
    const t=this.table!
    try{
      const table:Table=t.kind==='poker'?{kind:'poker',p:poker!.pokerStep(t.p,a as Action)}:{kind:'mahjong',g:step(t.g,a as Move,seat as Seat)}
      this.setTable(table)
    }catch{return fail('本次操作不符合房间规则')}
    return {view:this.snapshot(seat)}
  }
  private setTable(t:Table){
    // The whole shared phase has one deadline and one action token. A seat's
    // confirmation updates everyone without invalidating other seats' requests.
    const shared=t.kind==='mahjong'&&choosing(t.g)&&this.table?.kind==='mahjong'&&
      this.table.g.number===t.g.number&&this.table.g.phase===t.g.phase
    this.table=t;this.bank=beanTotals(t);this.rev++
    if(!shared){this.turn++;this.since=Date.now()}
    if(done(t)){
      const start=t.kind==='mahjong'?t.g.startingScores:t.p.starting
      this.scores=this.scores.map((before,i)=>before+this.bank[i]-start[i])
      this.seriesScores=this.seriesScores.map((before,i)=>before+this.bank[i]-start[i])
      this.dealer=t.kind==='mahjong'?t.g.nextDealer:(t.p.dealer+1)%this.setup.count
      if(this.hand<this.setup.rounds){this.nextAt=this.since+breakMs;return}
      this.members.forEach((m,i)=>{
        if(i===0){m.auto=false;return}
        if(m.bot&&i<this.setup.humans)this.members[i]=member(i,false,true)
        else if(!m.bot){m.ready=false;m.auto=false}
      })
    }
  }
  tick(now=Date.now()){
    if(this.closed)return
    this.members.forEach((m,i)=>{
      if(i>0&&m.online&&!m.bot&&now-m.last>dropMs){m.online=false;m.ready=false;this.rev++}
    })
    if(this.nextAt!==null){
      if(this.pausedFor===null&&now>=this.nextAt)this.deal(true)
      return
    }
    const t=this.table,turn=this.turn
    if(this.current<0||!t||now-this.since<550)return
    const actors=t.kind==='mahjong'&&choosing(t.g)?seats.filter(s=>canAct(t.g,s)):[this.current]
    for(const s of actors){
      if(this.turn!==turn)break
      const m=this.members[s]
      if(!m.bot&&!m.empty&&m.online&&!m.auto&&now-this.since<turnMs)continue
      if(!m.auto&&!m.empty&&!m.bot&&m.online){m.auto=true;this.rev++}
      const move=t.kind==='mahjong'?localMove({...t.g,current:s as Seat}):bots!.pokerBot(t.p)
      this.play(move,s)
    }
  }
}
