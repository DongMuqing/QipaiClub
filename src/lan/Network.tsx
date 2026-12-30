import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {DoorOpen,History,Home,LogOut,Maximize,Minimize,Trophy,Volume2,VolumeX,Wifi} from 'lucide-react'
import {type Preferences,archive,clack,unlockAudio} from '../store'
import {android,namesBySeat,type Identity,native} from '../ai/providers'
import {Orientation} from '../ui/Orientation'
import {ReactionButton,TableReactions} from '../ui/Reactions'
import type {ReactionKind} from '../reactions'
import {TileLibrary} from '../art/Tiles'
import {Backdrop} from '../art/Landscape'
import {done} from '../lobby/session'
import {choosing} from '../game/engine'
import {Change,Coin,Modal,type Panel} from '../ui/Controls'
import {closePicker} from '../ui/Picker'
import {HelpDialog,HistoryDialog,ScoreDialog} from '../ui/Dialogs'
import {MahjongRoom} from '../ui/MahjongRoom'
import {Entry,Waiting} from './Entry'
import {RoomDice} from '../dice/RoomDice'
import type {View,Command,Setup,Reply} from './core'
import {createGuest,createHost,forget,visitor,lastVisit,secret,type RoomLink} from './transport'
import './lan.css'

const poker=ALL_GAMES?require('../poker/Table') as typeof import('../poker/Table'):null
function Series({view:v,timer,send,busy}:{view:View;timer:number;send:(c:Command)=>void;busy:boolean}){
  if(!(v.setup.rounds>1))return null
  const order=v.lineup.map((p,i)=>({name:p.name,seat:i,value:v.seriesScores[i]})).sort((a,b)=>b.value-a.value)
  return <section className="series-box">
    <div className="series-strip"><b>本场第 {v.hand} / {v.setup.rounds} 局</b>
      <span>{v.between?v.paused?'房主已暂停连打':`${timer} 秒后自动开局`:done(v.table)?'本场已结束':'对局中'}</span>
      {v.between&&v.self===0&&<div className="series-buttons">
        <button disabled={busy} onClick={()=>send({op:'pause',round:v.round,value:!v.paused})}>{v.paused?'继续倒计时':'暂停倒计时'}</button>
        <button disabled={busy} onClick={()=>send({op:'next',round:v.round})}>立即下一局</button>
      </div>}
    </div>
    <details key={v.round} open={done(v.table)&&!v.between}><summary>本场累计盈亏 · 豆</summary>
      <div className="series-ranks">{order.map(({name,value,seat})=><div key={seat} className={seat===v.self?'mine':''}><span>{name}{seat===v.self?'（我）':''}</span><Change value={value}/></div>)}</div>
    </details>
  </section>
}
interface Props{mode:'create'|'join';prefs:Preferences;close:()=>void;toggleFull:()=>void;fullscreen:boolean;avatar:number}
export function Network({mode,prefs,close,toggleFull,fullscreen,avatar}:Props){
  const [busy,mark]=useState(false)
  const [view,update]=useState<View|null>(null)
  const [error,fail]=useState('')
  const [message,display]=useState('')
  const [panel,open]=useState<Panel>(null)
  const [showRoom,wait]=useState(true)
  const [leaving,ask]=useState(false)
  const [closing,shutting]=useState(false)
  const [link,bind]=useState<RoomLink|null>(null)
  const [audio,sound]=useState(prefs.sound)
  const [timer,seconds]=useState(0)
  const [retrying,offline]=useState(false)
  const [startError,report]=useState('')
  const ref=useRef<RoomLink|null>(null),sounding=useRef(audio),prior=useRef<View|null>(null)
  const locked=useRef(false),mounted=useRef(true),deadline=useRef(0),timerId=useRef(0)
  const notify=useCallback((s:string)=>{window.clearTimeout(timerId.current);display(s);timerId.current=window.setTimeout(()=>display(''),3400)},[])
  useEffect(()=>{sounding.current=audio},[audio])
  const finish=useCallback((why='')=>{
    ref.current?.end();ref.current=null;prior.current=null;bind(null);update(null);open(null);ask(false);shutting(false);wait(true);offline(false);report('');fail(why);display('')
  },[])
  const absorb=useCallback((res:Reply)=>{
    offline(false)
    if(res.gone){finish(res.error||'');return}
    if(res.error){fail(res.error);notify(res.error);return}
    const v=res.view,old=prior.current
    if(!v||old&&old.rev>=v.rev)return
    fail('')
    if(old?.turn===v.turn&&old.table&&!(old.table.kind==='mahjong'&&choosing(old.table.g)))v.table=old.table
    deadline.current=Date.now()+v.timer;seconds(Math.ceil(v.timer/1000))
    if(v.dice&&(old?.round!==v.round||v.dice.result&&!old?.dice?.result)){
      wait(false);open(null)
      if(sounding.current&&old)clack(v.dice.result?'win':'deal')
    }
    if(v.table&&old?.turn!==v.turn){
      const ended=done(v.table)
      if(ended||!old||old.round!==v.round){wait(false);open(ended?'result':null);if(!ended&&v.note)notify(v.note)}
      if(sounding.current)clack(ended?'win':old?.round!==v.round?'deal':'discard')
    }
    prior.current=v;update(v)
  },[finish,notify])
  async function connect(request:()=>Promise<RoomLink>){
    if(locked.current)return
    locked.current=true;mark(true);fail('')
    let active:RoomLink|undefined
    try{
      active=await request()
      if(!mounted.current){active.end();return}
      const response=await active.dispatch({op:'join'})
      if(!response.view||!mounted.current){active.end();fail(response.error||'无法加入此房间');return}
      ref.current=active;bind(active);absorb(response)
    }catch(e){active?.end();fail(e instanceof Error&&/房间|端口|网络权限/.test(e.message)?e.message:'无法连接房主，请核对地址和 Wi-Fi，确认房间仍在运行')}
    finally{locked.current=false;mark(false)}
  }
  function join(address:string,code:string,name:string,face:number,resume=false){
    if(!native&&!visitor){
      const data=new URLSearchParams({name,portrait:String(face)})
      window.location.assign(`http://${address}/#${code}&${data.toString()}`);return
    }
    const saved=lastVisit()
    const key=(resume||saved?.address===address&&saved.code===code)&&saved?saved.key:secret()
    void connect(async()=>createGuest({address,code,name,avatar:face,key}))
  }
  function create(o:Setup,name:string,face:number){void connect(()=>createHost(o,name,face,report))}
  // Emotes and turns are independent. Never lock a play button for a sticker.
  async function react(reaction:ReactionKind){
    if(!view||!link||closing)return
    try{
      const response=await link.dispatch({op:'react',reaction,round:view.round})
      if(ref.current!==link)return
      if(response.error&&!response.gone)notify(response.error)
      else absorb(response)
    }catch{if(ref.current===link)notify('表情发送失败，请稍后再试')}
  }
  async function send(c:Command){
    if(locked.current||!link)return
    locked.current=true;mark(true)
    try{const r=await link.dispatch(c);if(ref.current===link)absorb(r)}
    catch{offline(true);notify('连接中断，正在重新连接，请稍后再试')}
    finally{locked.current=false;mark(false)}
  }
  useEffect(()=>{
    mounted.current=true
    // Two rooms on the same host often differ only by the URL fragment.
    // Re-fetch the page too, since the host may have switched editions.
    const invited=()=>{if(/^#\d{6}(?:&|$)/.test(location.hash))window.location.reload()}
    if(visitor){
      window.addEventListener('hashchange',invited)
      const [code,query]=location.hash.slice(1).split('&',2),params=new URLSearchParams(location.hash.slice(8))
      const last=lastVisit()
      if(last)join(last.address,last.code,last.name,last.avatar,true)
      else if(query&&/^\d{6}$/.test(code)){
        history.replaceState(null,'','#'+code)
        join(location.host,code,params.get('name')||'',Number(params.get('portrait')))
      }
    }
    return ()=>{mounted.current=false;ref.current?.end();window.removeEventListener('hashchange',invited);window.clearTimeout(timerId.current)}
  },[])
  useEffect(()=>{
    if(!link||closing)return
    let dead=false,working=false,timeout=0
    const poll=async()=>{
      if(dead||working||ref.current!==link)return
      working=true
      try{
        const reply=await link.dispatch({op:'sync',rev:prior.current?.rev})
        if(!dead&&ref.current===link)absorb(reply)
      }catch{if(!dead&&ref.current===link)offline(true)}
      finally{working=false;if(!dead)timeout=window.setTimeout(poll,link.host?140:420)}
    }
    void poll()
    const t=window.setInterval(()=>{if(!prior.current?.paused)seconds(Math.max(0,Math.ceil((deadline.current-Date.now())/1000)))},250)
    const onFocus=()=>{if(!document.hidden&&!working){window.clearTimeout(timeout);void poll()}}
    document.addEventListener('visibilitychange',onFocus)
    return ()=>{dead=true;window.clearTimeout(timeout);window.clearInterval(t);document.removeEventListener('visibilitychange',onFocus)}
  },[link,absorb,closing])
  useEffect(()=>{
    if(!link||link.host||!retrying||closing)return
    const timeout=window.setTimeout(()=>finish('房主连接已中断。若房间仍在运行，可点「重连上次房间」返回原座位。'),35000)
    return ()=>window.clearTimeout(timeout)
  },[retrying,link,closing,finish])
  useEffect(()=>{
    if(!link?.host||!navigator.wakeLock)return
    let wake:WakeLockSentinel|undefined,live=true
    const lock=async()=>{if(!document.hidden)try{wake=await navigator.wakeLock.request('screen');if(!live)void wake.release()}catch{/* optional */}}
    void lock();document.addEventListener('visibilitychange',lock)
    return ()=>{live=false;void wake?.release();document.removeEventListener('visibilitychange',lock)}
  },[link])
  function toRoom(){open(null);wait(true)}
  function back(){
    if(closing||closePicker())return true
    const x=document.querySelector<HTMLButtonElement>('dialog[open] .modal-top .icon-btn')
    if(x)x.click()
    else if(!link)close()
    else if(showRoom)ask(true)
    else toRoom()
    return true
  }
  useEffect(()=>{window.gameBack=back;return ()=>{delete window.gameBack}})
  const ids=useMemo(()=>view?view.members.map((_,s):Identity=>{
    const i=(s+view.self)%view.members.length,m=view.members[i]
    const player=view.lineup?.[i]??m,ended=done(view.table)
    const offline=!ended&&!m.online&&!player.bot
    return {name:!ended&&m.bot&&!player.bot?m.name:player.name,portrait:player.portrait,human:!player.bot&&(!m.bot||ended),offline,
      description:player.bot?'本地 AI':offline?'掉线代打':!ended&&(m.bot||m.auto)?'托管中':i===0?'房主':'真人'}
  }):[],[view])
  const exit=async()=>{
    if(!link||closing)return
    shutting(true);ref.current=null
    if(link.host)await link.dismiss?.()
    else{
      forget()
      if(!retrying)await Promise.race([link.dispatch({op:'leave'}).catch(()=>{}),new Promise(ok=>setTimeout(ok,1500))])
    }
    if(!mounted.current)return
    finish();if(!visitor)close()
  }
  const table=view?.table??null,g=table?.kind==='mahjong'?table.g:null,p=table?.kind==='poker'?table.p:null
  const actions=(v:Panel)=>v==='new'||v==='three'||v==='texas'?toRoom():open(v)
  const leavePanel=()=>open(null)
  const act=(move:Command['move'])=>{if(!busy)void send({op:'move',move,turn:view?.turn})}
  const auto=!!view?.members[view.self]?.auto
  const automate=(value:boolean)=>void send({op:'auto',value})
  const inGame=!showRoom&&view&&link&&(table||view.dice)
  const Audio=audio?Volume2:VolumeX,Full=fullscreen?Minimize:Maximize
  const title=link?'房间 '+link.code:'局域网对战'
  const series=view&&<Series view={view} timer={timer} send={send} busy={busy}/>
  return <TableReactions.Provider value={view?.reactions??[]}><div className={'app network-app'+(inGame&&g&&android?' mobile-mahjong':'')} onPointerDown={()=>{if(audio)unlockAudio()}}>
    <TileLibrary/><Backdrop table={!!inGame}/>
    <header>
      <button className="brand" aria-label={inGame?'查看房间':link?'退出确认':'局域网菜单'} onClick={back}><Wifi/><h1>{title}</h1></button>
      {inGame&&<nav aria-label="房间菜单"><button onClick={toRoom}><Home/>房间</button>{table&&<><button onClick={()=>open('score')}><Trophy/>记分牌</button><button onClick={()=>open('history')}><History/>牌局记录</button></>}<ReactionButton key={`${view.round}-${done(table)}`} network send={react}/></nav>}
      <div className="header-tools">
        {inGame&&table&&(!done(table)||view.between)&&<span className="lan-time" title={view.between?'下一局倒计时':'行动倒计时'}>{view.paused?'暂停':`${timer}s`}</span>}
        {inGame&&table&&<span className="my-beans"><Coin/>{view.bank[view.self].toLocaleString('en-US')}<small>豆</small></span>}
        {inGame&&g&&android&&<Orientation notify={notify}/>}
        <button className="icon-btn" aria-label="牌桌音效" onClick={()=>{unlockAudio();sound(!audio)}}><Audio/></button>
        <button className="icon-btn fullscreen-btn" aria-label="全屏显示" onClick={toggleFull}><Full/></button>
        {link&&<button className="icon-btn" aria-label={link.host?'解散确认':'离开确认'} onClick={()=>ask(true)}><LogOut/></button>}
      </div>
    </header>
    {link&&view?inGame?<>
      {view.dice&&<RoomDice view={view} send={send} busy={busy||leaving||retrying||closing} sound={audio} back={toRoom}/>}
      {g&&<MahjongRoom g={g} network rounds={view.setup.rounds} prefs={{...prefs,sound:audio}} panel={panel} open={actions} ids={ids} act={act} auto={auto} automate={automate} notify={notify}/>}
      {p&&poker&&<poker.Room p={p} network rounds={view.setup.rounds} ids={ids} open={actions} act={act} auto={auto} automate={automate}/>}
      {g&&(panel==='score'||panel==='result')&&<ScoreDialog network series={series} between={view.between} close={leavePanel} g={g} ids={ids} summary={panel==='result'} next={toRoom} history={()=>open('history')}/>}
      {g&&panel==='history'&&<HistoryDialog close={leavePanel} current={archive(g,namesBySeat(ids))} previous={[]}/>}
      {g&&panel==='help'&&<HelpDialog close={leavePanel}/>}
      {p&&poker&&<poker.Dialogs network series={series} between={view.between} p={p} ids={ids} open={actions} panel={panel} close={leavePanel} next={toRoom}/>}
    </>:<Waiting link={link} view={view} busy={busy} error={error} send={send} exit={()=>ask(true)} back={()=>{wait(false);if(done(table))open('result')}}/>:
    <Entry initial={mode} prefs={prefs.rules} nickname={prefs.name} avatar={avatar} close={close} busy={busy} error={error} create={create} join={join}/>}
    {(retrying||startError||message)&&<button className="toast" role="status" onClick={()=>{if(retrying||startError)ask(true);else display('')}}>{startError||(retrying?'正在重连房主，点此退出房间':message)}</button>}
    {leaving&&link&&<Modal title={link.host?'解散房间':'退出房间'} icon={DoorOpen} className="narrow" close={()=>{if(!closing)ask(false)}} footer={<><button className="btn" disabled={closing} onClick={()=>ask(false)}>取消</button><button className="btn red" disabled={closing} onClick={exit}>{closing?'正在关闭…':link.host?'确认解散':'确认退出'}</button></>}>
      <p>{view?.setup.game==='dice'?link.host?'解散后，所有玩家将断开连接，骰盅和本局汇总会一并清除。':view.dice&&!view.dice.result?'退出后，你的骰子仍会计入本局汇总，下一局起不再参与。':'确认离开骰盅房间？':<>{link.host?'解散后，所有牌友将断开连接，房间金币与战绩一并结束。':'主动退出后，本场剩余对局由本地 AI 代打。'}单机豆子和存档不受影响。</>}</p>
    </Modal>}
  </div></TableReactions.Provider>
}
