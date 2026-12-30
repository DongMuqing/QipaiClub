import {useEffect,useMemo,useState} from 'react'
import QRCode from 'qrcode-generator'
import { ArrowLeft,Check,ChevronRight,Copy,Crown,DoorOpen,Globe,LogIn,Play,Plus,Settings2,UserRound,UserRoundMinus,UsersRound,Wifi } from 'lucide-react'
import {Portrait} from '../art/Portraits'
import {variants,type Rules} from '../game/types'
import {ModeTable,RuleSettings} from '../ui/Dialogs'
import {Change,Coin,Modal,Row,Segmented} from '../ui/Controls'
import {Picker} from '../ui/Picker'
import {BaseRow,CapRow,NumberBox,RoundRow} from '../ui/Stakes'
import {defaultRounds,stakeError} from '../game/stakes'
import {breakMs,checkSetup,type RoomGame,type Setup,type View,type Command} from './core'
import {maxDice} from '../dice/roll'
import {maxDicePlayers} from '../dice/round'
import {canOpenRoom,parseInvite,lastVisit,visitor,type RoomLink} from './transport'
import {done} from '../lobby/session'
import {android} from '../ai/providers'
import {Scanner} from './Scanner'
const poker=ALL_GAMES?require('../poker/Table') as typeof import('../poker/Table'):null
const options:RoomGame[]=ALL_GAMES?['mahjong','three','texas','dice']:['mahjong']
const label=(v:RoomGame)=>v==='mahjong'?'四川麻将':ALL_GAMES?(v==='dice'?'摇骰子':v==='three'?'炸金花':'德州扑克'):''
const pretty=(n:number)=>n.toLocaleString('en-US')
const gameTitle=(o:Setup)=>o.game==='mahjong'?label(o.game)+' · '+variants[o.rules.mode].name:label(o.game)
export interface EntryProps {
  initial:'create'|'join';prefs:Rules;nickname:string;avatar:number;close:()=>void;busy:boolean;error:string
  create:(o:Setup,name:string,avatar:number)=>void;join:(address:string,code:string,name:string,avatar:number,resume?:boolean)=>void
}
export function Entry({initial,prefs,nickname,avatar,close,busy,error,create,join}:EntryProps){
  const last=lastVisit()
  const [mode,setMode]=useState(visitor?'join':initial)
  const [option,set]=useState<Setup>({game:'mahjong',count:4,humans:4,initial:10000,base:prefs.base,rules:prefs,rounds:defaultRounds})
  const [name,rename]=useState(nickname==='我'?'':nickname)
  const [face,choose]=useState(avatar||initial==='create'?avatar:-1)
  const [address,enter]=useState(visitor?location.host:last?.address||'')
  const [code,change]=useState(visitor?location.hash.slice(1,7):last?.code||'')
  const [warning,warn]=useState('')
  const [rules,more]=useState<Rules|null>(null)
  const isCreate=mode==='create'
  const issue=isCreate?checkSetup(option):''
  const patch=(v:Partial<Setup>)=>{set({...option,...v});warn('')}
  function switchGame(game:RoomGame){
    const count=game==='mahjong'||game==='dice'?4:game==='three'?5:6
    if(game!==option.game)patch({game,count,humans:count,base:game==='mahjong'?option.rules.base:5,bigBlind:game==='texas'?10:undefined,diceCount:game==='dice'?5:undefined})
  }
  function submit(){
    warn('')
    if(isCreate){const message=checkSetup(option);if(message)return warn(message);create(option,name,face)}
    else try{const parsed=parseInvite(address,code);join(parsed.address,parsed.code,name,face)}catch(e){warn((e as Error).message)}
  }
  const pickJoin=(text:string)=>{enter(text);const part=text.match(/#(\d{6})$/);if(part)change(part[1])}
  return <main className="lan-screen entry-screen"><div className="lan-page">
    <div className="lan-title"><h2><Wifi/>局域网对战</h2>{!visitor&&<button className="lobby-ledger" onClick={close}><ArrowLeft size={16}/>返回大厅</button>}</div>
    <div className="lan-card">
      {!visitor&&<div className="lan-tabs"><button aria-pressed={isCreate} onClick={()=>{setMode('create');if(face<0)choose(avatar);warn('')}}><Plus size={17}/>创建房间</button><button aria-pressed={!isCreate} onClick={()=>{setMode('join');warn('')}}><LogIn size={17}/>加入房间</button></div>}
      <div className="entry-body">
        <div className="me-area"><label><b>我的昵称</b><input maxLength={8} value={name} onChange={e=>rename(e.target.value)} placeholder={isCreate?'房主':'牌友'}/></label>
          <div className="face-choice" role="group" aria-label="选择头像" title={isCreate?'选择头像':'不选择时自动分配头像'}>{Array.from({length:9},(_,i)=><button key={i} aria-label={`头像 ${i+1}`} onClick={()=>choose(!isCreate&&face===i?-1:i)} aria-pressed={face===i}><Portrait seat={i}/></button>)}</div>
        </div>
        {isCreate?<>
          {ALL_GAMES&&<div className="lan-games">{options.map(game=><button key={game} aria-pressed={option.game===game} onClick={()=>switchGame(game)}>{label(game)}</button>)}</div>}
          {option.game==='mahjong'&&<ModeTable rules={option.rules} change={rules=>patch({rules})}/>}
          <div className="settings-box room-options">
            {option.game==='dice'?<>
              <Row label="房间人数上限" sub="含房主，满 2 人可开始">
                <Picker label="房间人数上限" icon={UsersRound} hint="含房主，满 2 人可开始" columns={2} value={option.count}
                  set={count=>patch({count,humans:count})} options={Array.from({length:maxDicePlayers-1},(_,i)=>({value:i+2,label:`${i+2} 人`}))}/>
              </Row>
              <Row label="每人骰子" sub={`1～${maxDice} 颗`}><div className="stake-edit">
                <Segmented options={[[3,'3 颗'],[5,'5 颗'],[10,'10 颗'],[maxDice,`${maxDice} 颗`]]} value={option.diceCount!} set={diceCount=>patch({diceCount})}/>
                <NumberBox name="每人骰子" value={option.diceCount!} set={diceCount=>patch({diceCount})} max={maxDice} unit="颗"/>
              </div></Row>
              <RoundRow value={option.rounds} set={rounds=>patch({rounds})}/>
            </>:<>
            {option.game!=='mahjong'&&poker?<poker.Players kind={option.game} count={option.count} choose={count=>patch({count,humans:option.humans===option.count?count:Math.min(count,option.humans)})}/>:null}
            <Row label="真人席位" sub={`共 ${option.count} 人 · ${option.count-option.humans} 位本地 AI`}>
              <Picker label="真人席位" icon={UsersRound} hint={`${option.count} 人桌 · 真人席位包含房主`} value={option.humans}
                display={`${option.humans} 人（含房主）`} set={humans=>patch({humans})} options={Array.from({length:option.count-1},(_,i)=>{
                  const n=i+2
                  return {value:n,label:`${n} 人`,detail:n===option.count?'全员真人':`${option.count-n} 位本地 AI`,
                    art:<span className="seat-key" aria-hidden="true">{Array.from({length:option.count},(_,j)=><i key={j} className={j<n?'human':''}/>)}</span>}
                })}/>
            </Row>
            <Row label="初始金币" sub="每人起始豆子，房间独立记分"><div className="init-money"><Coin/><input aria-label="初始金币" type="number" inputMode="numeric" min={100} max={999999} step={1} value={option.initial||''} placeholder="100～999999" onChange={e=>patch({initial:Number(e.target.value)})}/></div></Row>
            <RoundRow value={option.rounds} set={rounds=>patch({rounds})}/>
            {option.game==='mahjong'?<>
              <BaseRow max={option.initial} value={option.base} set={base=>patch({base,rules:{...option.rules,base}})}/>
              <CapRow value={option.rules.cap} set={cap=>patch({rules:{...option.rules,cap}})}/>
              <Row label="麻将细则" sub={`${option.rules.exchange?'换三张 · ':''}定缺 · 自摸${option.rules.selfDraw==='base'?'加底':'加番'}`}><button className="text-btn" onClick={()=>more(option.rules)}><Settings2 size={16}/>调整规则<ChevronRight size={14}/></button></Row>
            </>:poker&&<poker.Stakes kind={option.game} base={option.base} bigBlind={option.bigBlind??10} initial={option.initial} set={(base,bigBlind)=>patch({base,bigBlind})}/>}
            </>}
          </div>
          <p className="lan-note">{option.game==='dice'?`每人每局摇一次，可单独查看自己的点数。任何人都能全桌开盅，未摇的自动补摇，空位不计入。${option.rounds>1?'开盅后由房主开始下一局，无需重复准备。':''}`:option.rounds>1?`准备一次，连续打 ${option.rounds} 局。每局结算 ${breakMs/1000} 秒后自动发牌，房主可暂停或提前开局。`:'单局结束后回房间重新准备。'}</p>
          {!canOpenRoom&&<div className="lan-advice">创建房间需要监听局域网端口。请使用桌面端、安卓版，或从完整包中的「启动本地网页版」打开。此页面可加入已有房间。</div>}
        </>:<div className="join-fields">
          {android&&!visitor&&<Scanner busy={busy} found={(host,pin)=>{
            enter(host);change(pin);warn('');join(host,pin,name,face)
          }}/>}
          {!visitor&&<label>房主地址或邀请链接<input value={address} placeholder="192.168.1.8:18337" onChange={e=>pickJoin(e.target.value)} autoCapitalize="none" autoComplete="off" spellCheck={false}/></label>}
          <label>六位房间号<input className="room-pin" inputMode="numeric" maxLength={6} value={code} onChange={e=>change(e.target.value.replace(/\D/g,''))} placeholder="000000"/></label>
          {visitor&&<p className="lan-advice"><Globe size={16}/> 房主设备 · {location.host}</p>}
          {!!last&&<button className="text-btn" disabled={busy} onClick={()=>join(last.address,last.code,last.name,last.avatar,true)}>重连上次房间 · {last.code}<ChevronRight size={15}/></button>}
        </div>}
        <p className="lan-note">仅在可信的同一 Wi-Fi 或热点内使用。房间通过局域网明文传输，请勿向陌生人分享链接。{isCreate?'建房后请保持房主窗口开启。':''}</p>
        {(issue||error||warning)&&<p className="lan-error" role="alert">{issue||warning||error}</p>}
        <button className="btn gold lan-submit" disabled={busy||!!issue||isCreate&&!canOpenRoom} onClick={submit}>{isCreate?<Plus/>:<DoorOpen/>}{busy?'正在连接…':isCreate?'开设房间':'进入房间'}</button>
      </div>
    </div>
    {rules&&<Modal title="麻将细则" icon={Settings2} close={()=>more(null)} className="narrow" footer={<button className="btn gold" disabled={!!stakeError('mahjong',rules.base,option.initial,rules.cap)} onClick={()=>{patch({rules,base:rules.base});more(null)}}><Check/>完成</button>}><RuleSettings rules={rules} initial={option.initial} save={more}/></Modal>}
  </div></main>
}
function Invite({link}:{link:RoomLink}){
  const [address,set]=useState(link.addresses[0])
  const [copied,tip]=useState('复制链接')
  const url=`http://${address}/#${link.code}`
  const qr=useMemo(()=>{const q=QRCode(0,'M');q.addData(url);q.make();return q.createDataURL(5,20)},[url])
  async function copy(){
    try{
      if(navigator.clipboard)await navigator.clipboard.writeText(url)
      else{
        const el=document.createElement('textarea');el.value=url;document.body.appendChild(el);el.select();const ok=document.execCommand('copy');el.remove();if(!ok)throw new Error()
      }
      tip('已复制')
    }catch{tip('请长按链接复制')}
    window.setTimeout(()=>tip('复制链接'),2300)
  }
  return <div className="lan-invite"><img src={qr} alt="加入房间二维码"/><div><b>同一 Wi-Fi 扫码加入</b>
    <p>也可用浏览器打开邀请链接</p><code>{url}</code>
    <div className="copy-row"><button type="button" className="text-btn" onClick={copy}><Copy size={14}/>{copied}</button>
      {link.addresses.length>1&&<Picker label="选择网络地址" icon={Wifi} value={address} display={address.split(':')[0]} set={set}
        hint="选择与朋友在同一局域网的地址" options={link.addresses.map(a=>({value:a,label:a,detail:a.startsWith('127.')?'仅本机':''}))}/>}</div>
    {address.startsWith('127.')&&<small className="lan-error">本机地址仅可本机测试，请选局域网地址。</small>}
  </div></div>
}
export function Waiting({link,view:v,exit,send,error,busy,back}:{link:RoomLink;view:View;exit:()=>void;send:(c:Command)=>void;error:string;busy:boolean;back:()=>void}){
  const o=v.setup
  const ready=v.members[v.self].ready
  const isDice=o.game==='dice'
  const running=v.between||!!v.table&&!done(v.table)||!!v.dice&&!v.dice.result
  const humans=v.members.filter(m=>!m.empty&&!m.bot),empty=v.members.some(m=>m.empty)
  const [kick,choose]=useState<number|null>(null)
  const [fill,confirm]=useState(false)
  const cannot=humans.length<2||humans.some(v=>!v.online||!v.ready)
  const canFill=!isDice&&empty&&!cannot&&!running
  const canKick=kick!==null&&!running&&!v.members[kick]?.empty&&!v.members[kick]?.bot
  useEffect(()=>{if(!canFill)confirm(false)},[canFill])
  useEffect(()=>{if(!canKick)choose(null)},[canKick])
  return <main className="lan-screen"><div className="lan-page waiting-page">
    <div className="lan-title"><h2><Wifi/>房间 <span className="room-no">{link.code}</span></h2><button className="lobby-ledger" onClick={exit}><DoorOpen size={17}/>{link.host?'解散房间':'退出房间'}</button></div>
    <div className="lan-card wait-card">
      <section className="room-summary"><h3>{gameTitle(o)}</h3><div>{o.count} 人桌　·　{humans.length}/{o.humans} 位真人　·　{running?`第 ${v.hand}/${o.rounds} 局${v.between?v.paused?'已暂停':'结算中':'进行中'}`:`每场 ${o.rounds??1} 局 · ${v.round?'本场结束':'等待开局'}`}</div>{isDice?<p>每人 {o.diceCount} 颗 · 全桌开盅</p>:<p><Coin/>每人 {pretty(o.initial)} 豆　{ o.game==='texas'?`盲注 ${o.base}/${o.bigBlind??o.base*2}`:`底豆 ${o.base}`}</p>}
      {o.game==='mahjong'&&<small>{o.rules.exchange?'换三张 · ':''}定缺 · {o.rules.cap} 番封顶 · 自摸{o.rules.selfDraw==='base'?'加底':'加番'}{o.rules.transfer&&o.rules.mode!=='self'?' · 呼叫转移':''}{o.rules.settleDraw?' · 流局结算':''}</small>}</section>
      <div className="wait-grid"><section className="member-box"><h3><UsersRound size={18}/>同桌牌友 <small>{isDice?'仅真人参与':v.round?'余额 / 累计盈亏':'本局余额'}</small></h3>
        {v.members.map((m,i)=><div className={'member '+(i===v.self?'self':'')} key={i}>
          <i>{m.empty?<UserRound size={17}/>:<Portrait seat={m.portrait}/>}</i><div><b>{i===0&&<Crown size={14}/>}{!isDice&&m.empty&&running?'AI 补位':m.name}{i===v.self?'（我）':''}</b><small>{i===0?'房主':m.bot||!isDice&&m.empty&&running?'本地 AI':m.empty?'真人席位':!m.online?'离线 · 等待重连':m.auto?'托管中':running?'在线':m.ready?'已准备':'未准备'}</small></div>
          {!isDice&&(!m.empty||running)&&<span className="room-money"><strong><Coin/>{pretty(v.bank[i])}</strong>{v.round>0&&<Change value={v.scores[i]}/>}</span>}
          {link.host&&!running&&i>0&&!m.empty&&!m.bot&&<button className="icon-btn" aria-label={'移除'+m.name} onClick={()=>choose(i)}><UserRoundMinus size={16}/></button>}
        </div>)}
      </section><section className="share-area">
        {link.host?<Invite link={link}/>:<div className="guest-info"><Wifi/><b>已加入 {v.members[0].name} 的房间</b><p>你在 {v.self+1} 号位。{!isDice&&'牌桌会自动转到你的视角。'}</p></div>}
        <p className="lan-note">{isDice?'每人每局摇一次，任何人都能开盅汇总，未摇的自动补摇。请保持房主设备在前台。':<>{link.host?'房主设备负责发牌。请保持游戏在前台，避免锁屏。':'准备好后等待房主开局。请保留当前页面，断线后可在此重连。'}离线超过 18 秒由本地 AI 暂时代打，每次行动限时 90 秒。</>}</p>
        {v.note&&<p className="lan-note">{v.note}</p>}
        {(v.table||v.dice)&&<button className="text-btn" onClick={back}>{running?'返回本局':isDice?'查看上局汇总':'查看上局结算'}<ChevronRight size={15}/></button>}
      </section></div>
      {error&&<p role="alert" className="lan-error">{error}</p>}
      <div className="wait-controls">
        {running?<button className="btn gold" onClick={back}><Play/>返回牌桌</button>:link.host?<>
          <span>{cannot?humans.length<2?'等待至少一位朋友加入':'等待牌友准备':isDice?`${humans.length} 人已准备`:empty?'空位可用本地 AI 补齐':'全员已准备'}</span>
          <button className="btn gold" disabled={busy||cannot} onClick={()=>canFill?confirm(true):send({op:'start'})}><Play/>{v.round?o.rounds>1?'开始下一场':'开始下一局':'开始游戏'}</button>
        </>:<><span>{ready?'等待房主开局':'准备好后即可开始'}</span><button className={'btn '+(ready?'':'gold')} disabled={busy} onClick={()=>send({op:'ready',value:!ready})}><Check/>{ready?'取消准备':'准备'}</button></>}
      </div>
    </div>
    {fill&&canFill&&<Modal title="补齐空位" icon={UsersRound} className="narrow" close={()=>confirm(false)} footer={<><button className="btn" onClick={()=>confirm(false)}>继续等待</button><button className="btn gold" onClick={()=>{confirm(false);send({op:'start',value:true})}}>补齐开局</button></>}><p>本场共 {o.rounds} 局，剩余的 {o.count-humans.length} 个座位交给本地 AI。新朋友可在下一场前加入。</p></Modal>}
    {canKick&&<Modal title="移除牌友" icon={UserRoundMinus} className="narrow" close={()=>choose(null)} footer={<><button className="btn" onClick={()=>choose(null)}>取消</button><button className="btn red" onClick={()=>{send({op:'kick',seat:kick});choose(null)}}>确认移除</button></>}><p>将 {v.members[kick].name} 移出房间，释放此座位。</p></Modal>}
  </div></main>
}
