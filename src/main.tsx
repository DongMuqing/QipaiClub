import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bot, CircleHelp, History, House, ListChecks, Maximize, Minimize, Settings, Trophy, Volume2, VolumeX, Wallet, X, LogOut } from 'lucide-react'
import { android, defaultAI, migrateAI, native, identity, loadSecrets, namesBySeat, nativeRequest, portraitNames, type AIConfig, type Provider } from './ai/providers'
import { remoteMove } from './ai/client'
import { resolveBrand } from './ai/catalog'
import { localMove } from './game/bot'
import { canAct, choosing, newRound, step } from './game/engine'
import { seats, type Seat } from './game/tiles'
import { defaultRules, type Move, type Round, type Rules } from './game/types'
import {minimumBalance} from './game/stakes'
import { archive, clack, defaults, read, save, unlockAudio, type Preferences } from './store'
import brand from './art/brand.svg'
import fullBrand from './art/full.svg'
import { TileLibrary } from './art/Tiles'
import { PortraitLibrary } from './art/Portraits'
import { Backdrop, LandscapeLibrary } from './art/Landscape'
import { ArtProvider, useImages } from './art/Images'
import { HelpDialog, HistoryDialog, NewDialog, ScoreDialog, SettingsDialog } from './ui/Dialogs'
import { Providers } from './ui/Providers'
import { Appearance } from './ui/Appearance'
import { Coin, Modal, type Panel } from './ui/Controls'
import {closePicker} from './ui/Picker'
import { MahjongRoom } from './ui/MahjongRoom'
import { Lobby, WalletDialog } from './lobby/Lobby'
import { beanTotals, done, getSession, record, replenish, saveKey, startingBeans, title, type Table } from './lobby/session'
import type { PokerKind, Action } from './poker/engine'
import './styles.css'
import {Network} from './lan/Network'
import {visitor} from './lan/transport'
import {Orientation} from './ui/Orientation'
import {DiceRoom} from './dice/DiceRoom'
import {ReactionButton,TableReactions} from './ui/Reactions'
import {reactionDuration,type Reaction} from './reactions'
import './ui/landscape.css'

// The mahjong entry is compiled without the poker module or its art and styles.
const poker=ALL_GAMES ? require('./poker/Table') as typeof import('./poker/Table') : null
const brandName=ALL_GAMES?'棋牌小馆':'川麻小馆'
type Request={kind:'mahjong';rules:Rules}|{kind:PokerKind;base:number;bigBlind?:number;count:number}
type Choice=Move|Action

// Each opening seat has its own timer and, if assigned, its own model request.
// Keep an in-flight response while a dialog is open, without charging twice.
type SubmitOpening=(g:Round,s:Seat,m:Move)=>void
function OpeningSeat({round,seat,provider,paused,speed,submit,issue}:{
  round:Round;seat:Seat;provider?:Provider;paused:boolean;speed:number;submit:SubmitOpening;issue:(p:Provider,e:unknown)=>void
}){
  const [snapshot]=useState<Round>(()=>({...round,current:seat}))
  const job=useRef<{controller:AbortController;result:Promise<Move>}|null>(null)
  useEffect(()=>()=>{job.current?.controller.abort();job.current=null},[provider])
  useEffect(()=>{
    if(paused)return
    let cancelled=false
    const timer=window.setTimeout(async()=>{
      let choice:Move
      if(provider){
        if(!job.current){
          const controller=new AbortController()
          job.current={controller,result:remoteMove(snapshot,provider,controller.signal)}
        }
        try{choice=await job.current.result}
        catch(e){
          if(cancelled)return
          issue(provider,e);choice=localMove(snapshot)
        }
      }else choice=localMove(snapshot)
      if(!cancelled)submit(snapshot,seat,choice)
    },job.current?0:speed*.48)
    return ()=>{cancelled=true;window.clearTimeout(timer)}
  },[snapshot,seat,provider,paused,speed,submit,issue])
  return null
}
function readPrefs(){
  const old=read<Preferences>('preferences',()=>defaults)
  return {...defaults,...old,rules:{...defaultRules,...old.rules}}
}
function App(){
  const art=useImages()
  const [session,update]=useState(getSession)
  const [home,atHome]=useState(true)
  const [network,lan]=useState<'create'|'join'|null>(visitor?'join':null)
  const [prefs,preferences]=useState(readPrefs)
  const [ai,saveAI]=useState(()=>migrateAI(read<AIConfig>('ai',()=>defaultAI)))
  const [failures,setFailures]=useState<Record<string,string>>({})
  const [loaded,ready]=useState(!native)
  const [auto,automate]=useState(false)
  const [panel,open]=useState<Panel>(null)
  const [draft,choose]=useState(prefs.rules)
  const [queued,enqueue]=useState<Request|null>(null)
  const [toast,display]=useState('')
  const [reaction,react]=useState<Reaction|null>(null)
  useEffect(()=>{react(null)},[home,session.serial])
  useEffect(()=>{if(reaction){const id=window.setTimeout(()=>react(null),reactionDuration);return ()=>window.clearTimeout(id)}},[reaction])
  const [fullscreen,full]=useState(false)
  const [storageWarning,warn]=useState(false)
  const notice=useRef(0)
  const notify=useCallback((message:string)=>{
    window.clearTimeout(notice.current);display(message)
    notice.current=window.setTimeout(()=>display(''),3800)
  },[])
  const playerCount=session.table?.kind==='poker'?session.table.p.people.length:4
  const avatar=prefs.avatar??0
  const ids=useMemo(()=>Array.from({length:playerCount},(_,s)=>{
    const id=identity(ai,s,failures,prefs.name)
    const portrait=s===0?avatar:s===avatar?0:s
    return {...id,portrait,name:s===0||id.provider?id.name:portraitNames[portrait]}
  }),[ai,failures,prefs.name,avatar,loaded,playerCount])
  const names=useMemo(()=>namesBySeat(ids),[ids])
  const table=session.table
  const g=table?.kind==='mahjong'?table.g:null
  const cards=table?.kind==='poker'&&poker?table.p:null
  const seat=g?.current??cards?.current??0
  const provider=ids[seat]?.provider
  const pending=useRef<{controller:AbortController;result:Promise<Choice>}|null>(null)
  const close=()=>open(null)
  const goHome=()=>{close();display('');automate(false);atHome(true)}
  const resume=()=>{close();atHome(false);if(done(table))open('result')}
  const edit=(rules:Rules)=>{choose(rules);open('new')}
  const show=(v:Panel)=>v==='new'?edit(prefs.rules):open(v)
  useEffect(()=>{
    if(native)void loadSecrets(ai).finally(()=>ready(true))
    const change=()=>full(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',change)
    return ()=>document.removeEventListener('fullscreenchange',change)
  },[])
  useEffect(()=>{
    if(network)return
    window.gameBack=()=>{
      if(closePicker())return true
      const modal=document.querySelector<HTMLButtonElement>('dialog[open] .modal-top .icon-btn')
      if(modal){modal.click();return true}
      if(panel){close();return true}
      if(!home){goHome();return true}
      return false
    }
    return ()=>{delete window.gameBack}
  },[panel,home,network])
  useEffect(()=>{if(!save('preferences',prefs))warn(true)},[prefs])
  useEffect(()=>{if(!save('ai',ai))warn(true)},[ai])
  useEffect(()=>{if(!save(saveKey,session))warn(true)},[session])
  const submitOpening=useCallback<SubmitOpening>((round,s,m)=>{
    // Merge each answer into the most recent state, including answers that
    // arrive in the same render batch as the human player's confirmation.
    update(old=>{
      const t=old.table
      if(t?.kind!=='mahjong'||t.g.number!==round.number||t.g.phase!==round.phase||!canAct(t.g,s))return old
      return {...old,table:{kind:'mahjong',g:step(t.g,m,s)}}
    })
  },[])
  const openingIssue=useCallback((p:Provider,e:unknown)=>{
    const detail=(e as Error).message
    setFailures(prev=>({...prev,[p.id]:detail}))
    notify(`${resolveBrand(p).name} ${detail}，本地 AI 已接管`)
  },[notify])
  const act=useCallback((m:Choice)=>{
    if(!table||done(table))return
    if(g&&choosing(g)){
      if(!canAct(g,0))return
      display('');if(prefs.sound)clack(g.phase==='exchange'?'deal':'tap')
      submitOpening(g,0,m as Move);return
    }
    const next:Table=table.kind==='mahjong'?{kind:'mahjong',g:step(table.g,m as Move)}:{kind:'poker',p:poker!.pokerStep(table.p,m as Action)}
    display('')
    if(prefs.sound)clack(done(next)||m.type==='hu'?'win':m.type==='discard'||m.type==='call'?'discard':m.type==='exchange'?'deal':['pass','missing','check','fold','look'].includes(m.type)?'tap':'meld')
    update(old=>done(next)?record(old,next,names):{...old,table:next,balances:beanTotals(next,old.balances)})
    if(done(next)){automate(false);open('result')}
  },[table,g,names,prefs.sound,submitOpening])
  useEffect(()=>()=>{pending.current?.controller.abort();pending.current=null},[table,provider])
  useEffect(()=>{
    if(!loaded||home||panel||!table||done(table)||(g&&choosing(g))||(!seat&&!auto))return
    let paused=false
    const fast=g?.phase==='claim'
    const timer=window.setTimeout(async()=>{
      const fallback=()=>table.kind==='mahjong'?localMove(table.g):poker!.pokerBot(table.p)
      if(!provider){act(fallback());return}
      if(!pending.current){
        const controller=new AbortController()
        const result=table.kind==='mahjong'?remoteMove(table.g,provider,controller.signal):poker!.remotePoker(table.p,provider,controller.signal)
        pending.current={controller,result}
      }
      let choice:Choice
      try {choice=await pending.current.result}
      catch(e){
        if(paused)return
        const detail=(e as Error).message
        setFailures(prev=>({...prev,[provider.id]:detail}));act(fallback());notify(`${resolveBrand(provider).name} ${detail}，本地 AI 已接管`)
        return
      }
      if(!paused)act(choice)
    },pending.current?0:prefs.speed*(fast?.48:1))
    return ()=>{paused=true;window.clearTimeout(timer)}
  },[loaded,home,panel,table,seat,auto,provider,g,prefs.speed,act,notify])

  function begin(request:Request,confirmed=false){
    if(!done(table)&&!confirmed){enqueue(request);open('leave');return}
    let previous=session
    if(table&&!done(table)){
      const finished:Table=table.kind==='poker'?{kind:'poker',p:poker!.leavePoker(table.p)}:table
      previous=record(previous,finished,names,true)
    }
    const size=request.kind==='mahjong'?4:request.count
    const minimum=request.kind==='mahjong'?minimumBalance('mahjong',request.rules.base,startingBeans):minimumBalance(request.kind,request.base,startingBeans,request.bigBlind)
    const funded=replenish(previous,minimum,size)
    const prior=funded.balances.slice(0,size),dealer=funded.dealer%size
    const n=funded.serial+1
    const next:Table=request.kind==='mahjong'?{kind:'mahjong',g:newRound(request.rules,n,dealer as Seat,prior)}:
      {kind:'poker',p:poker!.newPoker(request.kind,n,dealer,prior,request.base,undefined,request.bigBlind)}
    if(request.kind==='mahjong')preferences({...prefs,rules:request.rules})
    update({...funded,serial:n,table:next,balances:beanTotals(next,funded.balances)})
    atHome(false);automate(false);close();display('');enqueue(null)
    if(funded.balances[0]!==previous.balances[0])notify('余豆不足，已免费补充至 10,000 豆')
    if(prefs.sound)clack('deal')
  }
  async function toggleFull(){
    try {
      if(native){full(await nativeRequest('fullscreen',{})==='true');return}
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{notify('当前窗口不支持全屏')}
  }
  const Sound=prefs.sound?Volume2:VolumeX, Full=fullscreen?Minimize:Maximize
  if(network)return <Network mode={network} prefs={prefs} avatar={avatar} close={()=>{if(!visitor)lan(null)}} toggleFull={toggleFull} fullscreen={fullscreen}/>
  const showCards=!!cards&&poker&&!home
  return <TableReactions.Provider value={[reaction]}><div className={'app '+(home?'at-home':'at-table')+(!home&&g&&android?' mobile-mahjong':'')} onPointerDown={()=>{if(prefs.sound)unlockAudio()}}>
    <TileLibrary/><Backdrop table={!home}/>
    {g&&choosing(g)&&seats.map(s=>(s!==0||auto)&&canAct(g,s)?<OpeningSeat key={`${g.number}-${g.phase}-${s}`}
      round={g} seat={s} provider={ids[s].provider} paused={!loaded||home||!!panel} speed={prefs.speed} submit={submitOpening} issue={openingIssue}/>:null)}
    <header>
      <button className="brand" onClick={goHome} aria-label="返回大厅"><img src={ALL_GAMES?fullBrand:brand} alt=""/><h1>{brandName}</h1></button>
      <nav aria-label="主菜单">
        <button className={home?'playing':''} onClick={goHome}><House/>大厅</button>
        {home?<><button onClick={()=>edit(prefs.rules)}><ListChecks/>麻将玩法表</button><button onClick={()=>open('wallet')}><Wallet/>豆子账本</button></>:<>
          <button onClick={()=>open('score')}><Trophy/>记分牌</button>
          <button onClick={()=>open('history')}><History/>牌局记录</button></>}
        <button className={Object.keys(failures).length?'attention':''} onClick={()=>open('providers')}><Bot/>AI 供应商</button>
        {!home&&<ReactionButton key={`${session.serial}-${done(table)}`} send={kind=>react({kind,id:Date.now(),remaining:reactionDuration})}/>}
      </nav>
      <div className="header-tools" key={!home&&g&&android?'mahjong-tools':'general-tools'}>
        <button className="my-beans" onClick={()=>open('wallet')} title="我的豆子" aria-label={`我的豆子 ${session.balances[0]} 豆`}><Coin/>{session.balances[0].toLocaleString('en-US')}<small>豆</small></button>
        {!home&&g&&android&&<Orientation notify={notify}/>}
        <button className="icon-btn" aria-label={prefs.sound?'关闭音效':'开启音效'} title={prefs.sound?'关闭音效':'开启音效'} onClick={()=>{
          if(!prefs.sound){unlockAudio();clack()}
          preferences({...prefs,sound:!prefs.sound});notify(prefs.sound?'已关闭音效':'已开启音效')
        }}><Sound/></button>
        <button className="icon-btn fullscreen-btn" aria-label={fullscreen?'退出全屏':'全屏'} title={fullscreen?'退出全屏':'全屏'} onClick={toggleFull}><Full/></button>
        <button className="icon-btn" aria-label="游戏设置" title="游戏设置" onClick={()=>open('settings')}><Settings/></button>
      </div>
    </header>
    {home?<Lobby lan={lan} session={session} rules={prefs.rules} choose={rules=>preferences({...prefs,rules})} ids={ids} open={open} start={rules=>begin({kind:'mahjong',rules})} resume={resume} edit={edit}/>:
      g?<MahjongRoom g={g} prefs={prefs} panel={panel} open={show} ids={ids} act={act} auto={auto} automate={automate} notify={notify}/>:
      showCards?<poker.Room p={cards} ids={ids} open={open} act={act} auto={auto} automate={automate}/>:null}
    {toast&&<button role="status" className="toast" onClick={()=>display('')}>{toast}<X size={14}/></button>}
    {storageWarning&&<span className="storage-warning"><CircleHelp size={16}/>浏览器未允许保存进度</span>}
    {panel==='dice'&&home&&android&&<DiceRoom close={close} sound={prefs.sound}/>}
    {panel==='new'&&<NewDialog close={close} rules={draft} start={rules=>begin({kind:'mahjong',rules})} completed={done(table)||!g}/>}
    {poker&&(panel==='three'||panel==='texas')&&<poker.Start kind={panel} close={close} start={(base,count,bigBlind)=>begin({kind:panel,base,count,bigBlind})}/>}
    {panel==='leave'&&queued&&table&&<Modal title="切换对局" icon={LogOut} close={close} className="narrow" footer={<><button className="btn" onClick={close}>取消</button><button className="btn gold" onClick={()=>begin(queued,true)}>确认换桌</button></>}>
      <p>「{title(table)}」还没结束。{g?'换桌会结束本局，保留已经发生的豆子收支。':'换桌时你的手牌将按弃牌处理，已全下的手牌仍会参与摊牌。其余座位由本地 AI 完成结算。'}</p>
    </Modal>}
    {panel==='settings'&&<SettingsDialog close={close} prefs={prefs} save={v=>{preferences(v);close();notify('设置已保存')}}/>}
    {panel==='wallet'&&<WalletDialog session={session} close={close}/>}
    {panel==='art'&&art.loaded&&<Appearance avatar={avatar} close={close} apply={avatar=>{preferences({...prefs,avatar});close();notify('外观已保存到本机')}}/>}
    {panel==='help'&&!showCards&&<HelpDialog close={close} providers={()=>open('providers')}/>}
    {!home&&g&&(panel==='score'||panel==='result')&&<ScoreDialog close={close} g={g} summary={panel==='result'} ids={ids} next={()=>begin({kind:'mahjong',rules:prefs.rules})} history={()=>open('history')}/>}
    {!home&&g&&panel==='history'&&<HistoryDialog close={close} current={archive(g,names)} previous={session.history.slice(done(table)?1:0)}/>}
    {showCards&&<poker.Dialogs p={cards} ids={ids} panel={panel} open={open} close={close} next={()=>begin({kind:cards.kind,base:cards.base,bigBlind:cards.bigBlind,count:cards.people.length})}/>}
    {panel==='providers'&&<Providers home={home} config={ai} save={saveAI} close={close} failures={failures} retry={id=>setFailures(old=>{const copy={...old};delete copy[id];return copy})}/>}
  </div></TableReactions.Provider>
}
createRoot(document.getElementById('root')!).render(<><PortraitLibrary/><LandscapeLibrary/><ArtProvider><App/></ArtProvider></>)
