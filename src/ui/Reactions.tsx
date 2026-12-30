import {createContext,useContext,useEffect,useId,useState} from 'react'
import {createPortal} from 'react-dom'
import {SmilePlus} from 'lucide-react'
import {reactionKinds,reactions,type Reaction,type ReactionKind} from '../reactions'
import {Modal} from './Controls'
import './reactions.css'

export const TableReactions=createContext<(Reaction|null)[]>([])

function Sticker({kind}:{kind:ReactionKind}){
  const id=useId(),red=kind==='angry'||kind==='fire',dark='#592f26'
  const heart='M0 10C-4 6-13 1-10-5Q-7-12 0-6Q7-12 10-5C13 1 4 6 0 10Z'
  return <svg viewBox="0 0 80 80" aria-hidden="true" className={'sticker art-'+kind} strokeLinecap="round" strokeLinejoin="round">
    <defs><radialGradient id={id} cx="40%" cy="32%" r="70%">
      <stop stopColor={red?'#ffb65b':'#fff9af'}/><stop offset=".7" stopColor={red?'#ff6741':'#ffdc57'}/><stop offset="1" stopColor={red?'#e4472d':'#ff9e2b'}/>
    </radialGradient></defs>
    {kind==='flowers'?<g>
      <path d="M40 67Q23 53 9 56Q17 40 32 43L49 45Q54 29 73 32Q72 53 40 67Z" fill="#398960" stroke="#1a604a" strokeWidth="2"/>
      <path d="M14 40L36 74L52 74L68 39L36 54Z" fill="#ffde8f" stroke="#b37725" strokeWidth="2"/>
      <path d="M66 39L25 56L36 74L46 73Z" fill="#fff1c7" stroke="#b37725" strokeWidth="2"/>
      {['#fc678c','#ff865c','#f74768'].map((color,i)=><g key={color} transform={['translate(24 32) rotate(-18)','translate(53 24) rotate(15)','translate(43 39)'][i]}>
        {[0,60,120,180,240,300].map(a=><ellipse key={a} transform={`rotate(${a})`} cy="-9" rx="7" ry="9" fill={color} stroke="#b43348" strokeWidth="1.4"/>)}
        <circle r="8" fill="#ffd34c" stroke="#bc5942" strokeWidth="2"/><circle r="2.8" cx="-2" cy="-3" fill="#fff5bb"/>
      </g>)}
      <path d="M38 61Q17 48 22 64Q25 72 40 63Q58 76 60 63Q62 50 42 61Z" fill="#f15c79" stroke="#b43348" strokeWidth="2"/><circle cx="40" cy="62" r="5" fill="#fd9997"/>
    </g>:<>
      {kind==='fire'&&<g className="flames"><path d="M12 60Q-1 44 11 22Q14 34 20 32Q14 16 38 2Q34 16 48 22Q58 18 56 7Q69 17 66 34Q71 30 72 23Q84 56 62 69Z" fill="#ff572c" stroke="#b9331f" strokeWidth="2"/><path d="M10 50L20 35L25 40Q24 28 39 15Q38 23 53 30L57 20L66 44Z" fill="#ffc82f"/></g>}
      <g transform={kind==='fire'?'translate(5 16) scale(.87)':'translate(0 1)'}>
        <circle cx="40" cy="41" r="32" fill={`url(#${id})`} stroke={red?'#b82f21':'#cc741d'} strokeWidth="2.5"/>
        <path d="M18 27Q23 18 34 16" stroke="#fff9cf" strokeWidth="5" fill="none" opacity=".66"/>
        {[0,1].map(i=><g key={i} transform={i?'translate(80 0) scale(-1 1)':''}>
          <ellipse cx="20" cy="49" rx="7" ry="4" fill={red?'#ef3827':'#ff8452'} opacity=".72"/>
          {kind==='shock'&&<><ellipse cx="27" cy="36" rx="10" ry="12" fill="#fff" stroke={dark} strokeWidth="2"/><circle cx="28" cy="38" r="4.5" fill={dark}/><path d="M16 24L24 18" stroke={dark} strokeWidth="3.5"/></>}
          {red&&<><ellipse cx="27" cy="39" rx="5" ry="7" fill={dark}/><path d="M17 26L35 36" stroke={dark} strokeWidth="5"/></>}
          {kind==='love'&&<path d={heart} transform="translate(26 35) rotate(-10)" fill="#fc4966" stroke="#b4254b" strokeWidth="2"/>}
          {(kind==='laugh'||kind==='cry')&&<path d={kind==='laugh'?'M16 39Q25 24 34 38':'M17 33Q31 31 34 26M17 39Q25 44 33 39'} fill="none" stroke={dark} strokeWidth="4.5"/>}
          {kind==='cool'&&<><path d="M11 30H38Q38 53 22 46Q14 44 11 30" fill="#333147" stroke={dark} strokeWidth="2"/><path d="M18 40L24 33M24 42L30 35" stroke="#95dcd7" strokeWidth="2"/></>}
          {kind==='cry'&&<path d="M20 43L27 44L28 61Q25 75 17 66Q14 63 20 43" fill="#64cfea" stroke="#297bb2" strokeWidth="1.6"/>}
        </g>)}
        {kind==='shock'?<ellipse cx="40" cy="57" rx="7" ry="9" fill={dark}/>:kind==='cool'?<path d="M35 32H44M27 54Q40 66 54 51" stroke={dark} strokeWidth="4" fill="none"/>:kind==='angry'?<path d="M28 58Q39 45 52 58M59 14Q62 21 68 16M59 29Q60 21 68 26" stroke={dark} strokeWidth="4" fill="none"/>:<g>
          <path d={kind==='fire'||kind==='cry'?'M26 61Q39 33 54 61Q40 65 26 61Z':'M22 46Q40 51 58 46Q55 65 40 65Q25 65 22 46Z'} fill={dark} stroke={dark} strokeWidth="2"/>
          <path d="M32 60Q40 53 48 60Q42 65 32 60" fill="#ff8285"/>
        </g>}
      </g>
    </>}
  </svg>
}

export function ReactionButton({send,network=false}:{send:(kind:ReactionKind)=>void;network?:boolean}){
  const [menu,open]=useState(false)
  return <>
    <button type="button" className="react-btn" aria-label="表情" onClick={()=>open(true)}><SmilePlus/>表情</button>
    {menu&&createPortal(<Modal title="亮表情" className="narrow reaction-menu" icon={SmilePlus} close={()=>open(false)}>
      <div className="reaction-grid">{reactionKinds.map(kind=><button key={kind} onClick={()=>{open(false);send(kind)}}>
        <Sticker kind={kind}/><span>{reactions[kind]}</span>
      </button>)}</div>
      <p>{network?'点选后全桌可见，牌局继续进行':'点选后表情会显示在你的头像上'}</p>
    </Modal>,document.body)}
  </>
}

function Visible({reaction:r,name}:{reaction:Reaction;name:string}){
  const [on,show]=useState(true)
  useEffect(()=>{
    const timeout=window.setTimeout(()=>show(false),r.remaining)
    return ()=>window.clearTimeout(timeout)
  },[r.id,r.remaining])
  if(!on||!reactionKinds.includes(r.kind))return null
  return <span className="reaction-pop" role="img" aria-label={name+' · '+reactions[r.kind]}><Sticker kind={r.kind}/></span>
}
export function ReactionBadge({seat,name}:{seat:number;name:string}){
  const reaction=useContext(TableReactions)[seat]
  return reaction?<Visible key={reaction.id} reaction={reaction} name={name}/>:null
}
