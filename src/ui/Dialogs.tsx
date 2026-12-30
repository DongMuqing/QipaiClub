import { useState, type ReactNode } from 'react'
import { ArrowRight, BookOpen, Bot, Check, ChevronRight, History, Play, RotateCcw, Settings, Trophy } from 'lucide-react'
import { Portrait } from '../art/Portraits'
import { Piece } from '../art/Tiles'
import { seats, wind } from '../game/tiles'
import {canAct,choosing} from '../game/engine'
import { latestWin, modeName, modes, variants, type Payment, type Round, type RoundRecord, type Rules } from '../game/types'
import { type Preferences } from '../store'
import { namesBySeat, type Identity } from '../ai/providers'
import { Change, Coin, Modal, Row, Segmented, Toggle } from './Controls'
import {Picker} from './Picker'
import { Melds } from './Board'
import {BaseRow,CapRow} from './Stakes'
import {stakeError} from '../game/stakes'
import {startingBeans} from '../lobby/session'

type Close = {close:()=>void}
export function ModeTable({rules,change}:{rules:Rules;change:(r:Rules)=>void}) {
  return <div className="variants-box"><table className="variants" aria-label="麻将玩法表">
    <thead><tr><th>麻将玩法</th><th>胡牌规则</th><th>结束条件</th><th>换三张</th></tr></thead>
    <tbody>{modes.map(mode=>{
      const info=variants[mode]
      const chosen=rules.mode===mode
      const select=()=>{if(!chosen)change({...rules,mode,exchange:info.exchange})}
      return <tr key={mode} className={chosen?'chosen':''} onClick={select}>
        <td><button type="button" aria-pressed={chosen} onClick={e=>{e.stopPropagation();select()}}><i/>{info.name}</button></td>
        <td>{info.source}</td><td>{info.end}</td><td>{(chosen?rules.exchange:info.exchange)?'开启':'关闭'}</td>
      </tr>
    })}</tbody>
  </table></div>
}
export function RuleSettings({rules,save,initial=startingBeans}:{rules:Rules; save:(r:Rules)=>void;initial?:number}) {
  const edit = (v:Partial<Rules>) => save({...rules,...v})
  const issue=stakeError('mahjong',rules.base,initial,rules.cap)
  return <div className="settings-box">
    <BaseRow value={rules.base} set={base=>edit({base})} max={initial}/>
    <CapRow value={rules.cap} set={cap=>edit({cap})}/>
    {issue&&<p className="stake-warning" role="alert">{issue}</p>}
    <Row label="自摸"><Segmented options={[["base",'加底'],['fan','加番']]} value={rules.selfDraw} set={selfDraw=>edit({selfDraw})}/></Row>
    <Row label="换三张" sub="开局随机决定换牌方向"><Toggle label="换三张" checked={rules.exchange} set={exchange=>edit({exchange})}/></Row>
    {rules.mode!=='self'&&<Row label="呼叫转移" sub="杠后出牌点炮，转交本次杠豆"><Toggle label="呼叫转移" checked={rules.transfer} set={transfer=>edit({transfer})}/></Row>}
    <Row label="流局结算" sub="查花猪、查大叫、退税"><Toggle label="流局结算" checked={rules.settleDraw} set={settleDraw=>edit({settleDraw})}/></Row>
  </div>
}
export function NewDialog({close,rules,start,completed}:Close & {rules:Rules; start:(r:Rules)=>void;completed:boolean}) {
  const [next,setNext] = useState(rules)
  return <Modal title="麻将玩法表" icon={RotateCcw} close={close} className="mode-dialog" footer={<>
    <button className="btn" onClick={close}>取消</button><button className="btn gold" disabled={!!stakeError('mahjong',next.base,startingBeans,next.cap)} onClick={()=>start(next)}><Play/>开始对局</button></>}>
    <ModeTable rules={next} change={setNext}/>
    <p className="rule-summary">{variants[next.mode].label}</p>
    <RuleSettings rules={next} save={setNext}/>
    {!completed&&<p className="note">重新发牌将结束未完成的麻将局，已发生的豆子收支会保留。</p>}
  </Modal>
}

export function SettingsDialog({close, prefs, save}:Close & { prefs:Preferences; save:(p:Preferences)=>void }) {
  const [draft,set] = useState(prefs)
  const edit = (v:Partial<Preferences>)=>set({...draft,...v})
  return <Modal title="游戏设置" icon={Settings} close={close} className="narrow" footer={<>
    <button className="btn" onClick={close}>取消</button>
    <button className="btn gold" disabled={!!stakeError('mahjong',draft.rules.base,startingBeans,draft.rules.cap)} onClick={()=>save({...draft,name:draft.name.trim() || '我'})}><Check/>保存设置</button></>}>
    <div className="settings-box">
      <Row label="我的昵称"><input className="nick" aria-label="我的昵称" maxLength={8} value={draft.name} onChange={e=>edit({name:e.target.value})}/></Row>
      <Row label="出牌速度"><Segmented value={draft.speed} options={[[1100,'舒缓'],[650,'标准'],[235,'快速']]} set={speed=>edit({speed})}/></Row>
      <Row label="出牌方式"><Segmented value={Number(draft.singleTap)} options={[[0,'选中再打'],[1,'单击打出']]} set={n=>edit({singleTap:!!n})}/></Row>
      <Row label="牌桌音效"><Toggle label="牌桌音效" checked={draft.sound} set={sound=>edit({sound})}/></Row>
      <Row label="牌面数字"><Toggle label="牌面数字" checked={draft.numbers} set={numbers=>edit({numbers})}/></Row>
      <Row label="听牌提示"><Toggle label="听牌提示" checked={draft.assist} set={assist=>edit({assist})}/></Row>
    </div>
    <h3 className="section-title">麻将规则 · {modeName(draft.rules)} <small>下局生效</small></h3>
    <RuleSettings rules={draft.rules} save={rules=>edit({rules})}/>
  </Modal>
}

function Payments({items,names}:{items:Payment[];names:string[]}) {
  return <div className="payment-list">
    {items.length===0 && <p className="empty">胡牌或开杠后，这里会显示每笔豆子的去向。</p>}
    {[...items].reverse().map((p,i)=><div key={i} className="payment"><span>{names[p.from]}</span><ArrowRight size={15}/><span>{names[p.to]}</span><small>{p.reason}</small><strong>{p.amount} 豆</strong></div>)}
  </div>
}
export function ScoreDialog({network,close,g,ids,summary,next,history,series,between}:Close & {
  series?:ReactNode;between?:boolean
  network?:boolean;g:Round;ids:Identity[];summary:boolean;next:()=>void;history:()=>void
}) {
  const finished = g.phase === 'finished'
  return <Modal title={summary?'本局结算':'记分牌'} icon={Trophy} close={close} className="score-modal" footer={<>
    <button className="btn" onClick={history}><History/>牌局记录</button>
    {finished&&!between ? <button className="btn gold" onClick={next}>{network?'返回房间':'下一局'}<ChevronRight/></button> : <button className="btn gold" onClick={close}>{between?'查看牌桌':'继续对局'}</button>}
  </>}>
    <div className="score-head"><b>第 {g.number} 局 · {modeName(g.rules)}</b><small>底豆 {g.rules.base}　{g.rules.cap} 番封顶</small></div>
    {series}
    <div className="score-grid">
      <div className="score-row score-labels"><span>牌手</span><span>本局状态</span><span>本局盈亏</span><span>豆子余额</span></div>
      {seats.map(s=>{
        const p=g.players[s], w=latestWin(p)
        return <div key={s} className={`score-row ${s===0?'mine':''}`}>
          <span className="who"><i className={`portrait-${s}`}><Portrait seat={ids[s].portrait??s} src={ids[s].icon}/></i><span><b>{ids[s].name}</b><small>{wind(s,g.dealer)}家 · {ids[s].description}</small></span></span>
          <span>{w ? <><b className="success">{p.wins?.length?`胡 ${p.wins.length} 次`:w.self?'自摸':['首胡','二胡','三胡'][w.place-1]} · {w.fan} 番</b><small>{w.patterns.join('、')}{w.fan<w.rawFan ? `（原 ${w.rawFan} 番，已封顶）`:''}</small></> : finished ? p.flowerPig?'花猪':p.ready?'已听牌':p.ready===false?'未听牌':'未胡牌': choosing(g)?canAct(g,s)?(g.phase==='exchange'?'选牌中':'定缺中'):'已确认':canAct(g,s)?'行动中':'等待中'}</span>
          <Change value={p.score-g.startingScores[s]}/><strong><Coin/>{p.score}</strong>
        </div>
      })}
    </div>
    {finished && <><h3 className="section-title">牌局亮牌</h3><div className="end-hands">
      {seats.map(s=>{ const p=g.players[s],w=latestWin(p); return <div key={s} className="end-hand"><b>{ids[s].name}</b><Melds p={p}/>{p.hand.map(t=><Piece key={t} tile={t} className={p.win?.tile===t?'winning':''}/>)}{w&&(!w.self||p.wins?.length) && <Piece className="winning" tile={w.tile}/>}</div>})}
    </div></>}
    <h3 className="section-title">计分明细 <small>{g.ledger.length} 笔</small></h3>
    <Payments items={g.ledger} names={namesBySeat(ids)}/>
  </Modal>
}

export function HistoryDialog({close,current,previous}:Close & {current:RoundRecord;previous:RoundRecord[]}) {
  const [n, setN] = useState(0)
  const [tab, setTab] = useState(0)
  const rounds = [current,...previous]
  const r = rounds[n]
  const list = r.logs.filter(l=>l.kind!=='draw' || l.seat===0)
  return <Modal icon={History} title="牌局记录" close={close} className="history-modal">
    <div className="history-filters">
      <Picker label="选择牌局" icon={History} value={n} set={setN} options={rounds.map((it,i)=>({value:i,
        label:`${i===0?'当前局':`前 ${i} 局`} · ${variants[it.mode??'battle'].name} 第 ${it.number} 局`,
        detail:it.end?`${it.delta[0]>0?'+':''}${it.delta[0]} 豆`:undefined}))}/>
      <Segmented options={[[0,'出牌'],[1,'计分']]} value={tab} set={setTab}/>
    </div>
    {tab===1?<Payments items={r.ledger} names={r.names}/>:<div className="history-list">
      {[...list].reverse().map((l,i)=><div key={i} className={`history-row ${l.kind}`}>
        <small>{list.length-i}</small><b>{l.seat===undefined?'牌桌':r.names[l.seat]}</b><span>{l.text}</span>
        {l.tile!==undefined&&<Piece tile={l.tile}/>}
      </div>)}
    </div>}
  </Modal>
}
export function HelpDialog({close,providers}:Close & {providers?:()=>void}) {
  return <Modal title="玩法说明" icon={BookOpen} close={close} className="help-modal" footer={<>
    {providers&&<button className="btn" onClick={providers}><Bot/>AI 供应商</button>}<button className="btn gold" onClick={close}>知道了</button></>}>
    <h3>四川麻将 · 玩法选择</h3>
    <p>4 人使用万、筒、条各 36 张，共 108 张。点「新开一局」选择玩法和底豆，或到大厅切换牌桌。</p>
    <div className="fan-table">{modes.map(m=><div key={m}><b>{variants[m].name}</b>{variants[m].label}</div>)}</div>
    <ol className="steps">
      <li><b>换三张</b>四家同时选牌，各自选中 3 张同花色的牌。全员确认后按随机方向交换。点「推荐」可自动选牌。</li>
      <li><b>定缺</b>四家同时选一门花色，全部选好后才公布。手里有缺门时，必须先打完。不能碰、杠或胡缺门牌。</li>
      <li><b>出牌</b>默认点一下选牌，再点一次或按「出牌」打出。可碰、杠、胡，不能吃。跳过胡牌后，下次摸牌前只能胡更高番。</li>
      <li><b>胡牌</b>除自摸专场外可一炮多响、抢补杠。血流成河首次胡牌后保留听口，摸到新牌只可打出或再胡，不再碰杠，仍须支付其他人的胡牌和杠款。首位胡牌者下局坐庄，首次一炮多响由点炮者坐庄。</li>
    </ol>
    <h3>计分方式</h3>
    <p>每份豆子为底豆乘以 2 的番数次方，按所选番数封顶。点炮者支付，自摸由其余在场者各付一份。自摸加底在封顶后另加一份底豆，选加番时改为加 1 番。每笔支付以当时的剩余豆子为限，余额不会变成负数。</p>
    <div className="fan-table"><div><b>0 番</b>平胡</div><div><b>加 1 番</b>碰碰胡、金钩钓、每根、杠上花、杠上炮、抢杠胡、海底捞月、海底炮</div><div><b>加 2 番</b>清一色、七对、带幺九、将对</div></div>
    <p>同牌四张算一根。龙七对按七对加根计算，金钩钓和将对可叠加碰碰胡。直杠由点杠者付 2 底，暗杠由其余未胡者各付 2 底，补杠各付 1 底。开启呼叫转移后，杠后点炮须将该次杠分转给胡牌者，多人胡时平分。</p>
    <h3>牌墙摸完</h3><p>开启流局结算时，在还没胡的玩家间结算。仍有缺门为花猪，向每家非花猪付封顶分。其余未听者按听牌方最大可胡番数赔付。花猪及未听者退回未转移的杠分。</p>
    {providers?<><h3>AI 对战</h3><p>默认使用本地 AI。可为三个座位分别配置模型。只发送该座位的手牌、公开牌面和可选操作，接口可能按次计费。模型超时或出错将切回本地 AI。</p></>:<p>局域网房间由本地 AI 补位，无需 Token。</p>}
  </Modal>
}
