import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Bot, BookOpen, Lightbulb, Pause, RotateCcw } from 'lucide-react'
import type { Identity } from '../ai/providers'
import { bestDiscard, chooseExchange, chooseMissing, localMove } from '../game/bot'
import { canAct, choosing, legalMoves } from '../game/engine'
import { suitNames, tileName, type Tile } from '../game/tiles'
import { modeName, type Move, type Round } from '../game/types'
import type { Preferences } from '../store'
import { Board } from './Board'
import { Hand } from './Hand'
import { type Panel } from './Controls'

function useFrame() {
  const ref = useRef<HTMLElement>(null)
  const [size,setSize] = useState({w:window.innerWidth, h:window.innerHeight-64})
  useLayoutEffect(()=>{
    const el = ref.current!
    const update = () => setSize({w:el.clientWidth,h:el.clientHeight})
    const obs = new ResizeObserver(update)
    obs.observe(el); update()
    return ()=>obs.disconnect()
  },[])
  const {w,h}=size
  if(w>=480 && w/h>=1.35 && h<=595){
    const scale=Math.min(w/680,h/328,1.6)
    const width=w/scale,height=h/scale
    const side=Math.max(170,Math.min(220,width*.23))
    const boardHeight=Math.min(height-124,(width-2*side-12)*.94)
    const boardScale=boardHeight/514
    const boardWidth=Math.min(1120,(width-2*side-10)/boardScale)
    const style={'--land-w':`${width}px`,'--land-h':`${height}px`,'--land-scale':scale,
      '--side':`${side}px`,'--board-width':`${boardWidth}px`,'--board-scale':boardScale,'--land-board-h':`${boardHeight}px`,
      '--tile-size':`${Math.min(48,(width-166)/14.6)}px`} as CSSProperties
    return {ref,style,mode:'landscape'}
  }
  const phone = w/h < .92 || (w<680 && w<h)
  const ratio = Math.min(w/(phone?760:902), phone ? (h-(h<610?112:140))/1048 : h/862, 1.8)
  const width = w/ratio
  const tableWidth = Math.max(514,Math.min(628, 514 + (width - 930) * .20))
  const needShift = !phone && w/2 - 446*ratio < (w<=1150?151:184)
  const shift = needShift ? Math.min(90, 72/ratio) : 0
  const tileWidth = Math.min(61,(width-2*shift-(phone?22:needShift?50:22))/14.6)
  const style = {zoom:ratio, '--board-width':`${tableWidth}px`, '--tile-size':`${tileWidth}px`, '--shift':`${shift}px`, '--reserve':`${8/ratio}px`} as CSSProperties
  const mode = phone ? 'phone' : needShift ? 'compact' : 'normal'
  return {ref,style,mode}
}

interface Props {
  network?:boolean
  rounds?:number
  g:Round; prefs:Preferences; panel:Panel; open:(p:Panel)=>void; ids:Identity[]; auto:boolean; automate:(v:boolean)=>void
  act:(m:Move)=>void; notify:(message:string)=>void
}
export function MahjongRoom({network,rounds,g,prefs,panel,open,ids,auto,automate,act,notify}:Props){
  const frame=useFrame()
  const [selected,select] = useState<Tile[]>([])
  const turn=choosing(g)?null:g
  // A remote confirmation should never clear this player's unfinished choice.
  useLayoutEffect(()=>select([]),[turn,g.number,g.phase])
  useEffect(()=>{
    const key = (e:KeyboardEvent)=>{
      if (panel || e.repeat || e.altKey || e.metaKey || e.ctrlKey || document.querySelector('dialog[open]')) return
      if (e.key==='Escape') select([])
      if (auto || !canAct(g,0) || e.key!=='Enter' || (e.target as HTMLElement)?.closest('button')) return
      if (g.phase==='exchange' && selected.length===3) act({type:'exchange',tiles:selected})
      if (g.phase==='play' && selected.length===1) act({type:'discard',tile:selected[0]})
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[g,selected,auto,panel,act])

  function hint() {
    if (g.phase==='finished') return open('result')
    if (auto) return notify('取消托管后可手动选牌')
    if (g.players[0].win) return notify('你已胡牌，正在观战')
    if (!canAct(g,0)) return notify(choosing(g)?'已确认，请等待其他牌友':'轮到你时可以查看提示')
    if (g.phase==='exchange') { select(chooseExchange(g.players[0]));return notify('已选好同一花色的三张牌') }
    if (g.phase==='missing') return notify(`建议定缺${suitNames[chooseMissing(g.players[0])]}`)
    if (legalMoves(g).some(m=>m.type==='hu')) return notify('可以胡牌了')
    if (g.phase==='claim') return notify(`建议${localMove(g).type==='pass'?'过牌':localMove(g).type==='pong'?'碰牌':'开杠'}`)
    const {tile,distance,useful}=bestDiscard(g)
    select([tile]);notify(`建议打${tileName(tile)} · ${distance===0?'可听牌':`距听牌 ${distance} 步`} · ${useful} 张有效进张`)
  }
  return (
    <main ref={frame.ref} className={frame.mode} style={frame.mode==='landscape'?frame.style:undefined} onClick={e=>{if(e.currentTarget===e.target && g.phase!=='exchange') select([])}}>
      <aside className="round-info">
        <h2><i className="die"><i/><i/><i/><i/></i>第 {g.number}{rounds?`/${rounds}`:''} 局<span/>{modeName(g.rules)}</h2>
        <div>底豆 <b>{g.rules.base}</b><i/>封顶 <b>{g.rules.cap} 番</b></div>
      </aside>
      <section className="arena" style={frame.mode==='landscape'?undefined:frame.style}>
        <Board g={g} identities={ids} selected={g.phase==='play'?selected[0]:undefined} numbers={prefs.numbers} openScores={()=>open('score')}/>
        <Hand g={g} prefs={prefs} identities={ids} selected={selected} select={select} notify={notify} act={act} auto={auto} stop={()=>automate(false)} result={()=>open('result')}/>
      </section>
      <div className="toolbox">
        <button className="btn gold" onClick={()=>open('new')}><RotateCcw/>{network?'查看房间':'新开一局'}</button>
        <button className="btn" onClick={hint}><Lightbulb/>出牌提示</button>
        <button className={`btn ${auto?'dark':''}`} disabled={g.phase==='finished'} aria-pressed={auto} onClick={()=>{select([]); automate(!auto)}}>{auto?<Pause/>:<Bot/>}{auto?'取消托管':'自动托管'}</button>
        <button className="btn" onClick={()=>open('help')}><BookOpen/>玩法说明</button>
      </div>
    </main>
  )
}
