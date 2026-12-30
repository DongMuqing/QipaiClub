import {memo} from 'react'
import {useImages} from './Images'
import type {Game} from '../lobby/session'

const views:Game[]=ALL_GAMES?['mahjong','three','texas']:['mahjong']
const color=ALL_GAMES?[
  ['#319a9f','#c6eee0','#fff2bd','#649e9e','#327c80','#164953','#98c685','#203c3d','#ffeba4','#459d85'],
  ['#bd4147','#ffa062','#ffe08f','#dc765d','#ae4341','#652638','#f05834','#451e31','#ffed99','#ef8c39'],
  ['#14265f','#466dba','#f5b4a0','#5566a0','#2e4778','#152955','#9bcde1','#161c46','#ffdaa5','#5d93bd'],
]:[['#319a9f','#c6eee0','#fff2bd','#649e9e','#327c80','#164953','#98c685','#203c3d','#ffeba4','#459d85']]
const star='M0-8Q1-1 6 0Q1 .9 0 8Q-.6 1-6 0Q-.7-1 0-8Z'
const far='M-8 142L22 139L36 113L59 110L91 69L104 82L115 71L141 113L158 106L179 128L202 124L227 85L245 54L254 53L285 94L301 89L318 123L340 116L366 86L381 90L397 65L430 90L443 84L500 129V249H-8Z'
const mist='M-20 125C53 147 68 114 147 136C75 121 83 155-2 142L-8 156Q65 143 129 158Q50 143-10 174ZM507 94Q418 129 300 103Q351 104 392 102L320 97Q426 105 491 82ZM89 108Q148 89 243 110L179 105Q139 102 89 108M318 161Q359 148 402 155Q463 165 501 145L504 155Q460 172 409 163Q353 151 318 161'
const pine='M0 0L-3-28L-22-30L-9-33L-37-38L-14-40L-25-45L-15-47L-32-50L-21-52L-26-56L-8-54L-12-60L-27-65L-18-68L-21-71L-10-69L-16-77L-7-74L-4-81L-7-86L0-85L3-99L6-84L12-89L9-80L18-82L13-78L24-74L18-72L33-69L18-66L24-63L9-64L3-55L9-56L19-60L17-57L28-57L24-53L35-49L25-47L31-46L12-43L5-37L22-42L27-39L37-40L32-36L43-31L17-28L21-26L5-25L4 0Z'
const roof='M-60-24Q-48-14-29-21Q-5-33 0-44Q6-31 29-21Q47-13 60-24Q54-10 31-7Q0-4-31-7Q-55-11-60-24Z'
const bamboo='M0 0Q18-27 57-28Q34-20 0 0Q37-16 75 3Q44-3 0 0Q40 3 50 35Q26 16 0 0Q24 23 13 58Q12 35 0 0Q-17 19-42 22Q-18 9 0 0Z'
const bird='M-25-13Q-8-14 0-2Q9-14 23-7Q9-10 0 3Q-12-10-25-13Z'
const leaf='M0 0Q-3-12 9-22Q17-13 0 0M0-1Q19-5 25 1Q14 6 0-1M0 0Q5 11-6 14Q-8 6 0 0'
function Tower({shade,lamp,levels=3}:{shade:string;lamp:string;levels?:number}){
  return <g fill={shade} strokeLinejoin="round">
    <path d="M-43 4H43L33-6H-33ZM-29 1H29L18-103H-18Z"/>
    {Array.from({length:levels},(_,i)=><g key={i} transform={`translate(0 ${-i*31}) scale(${1-i*.075})`}>
      <path d="M-34 0H34V-22L17-29H-17L-34-22Z"/>
      {[-3,-2,-1,0,1,2,3].map(x=><rect key={x} height="13" width={x%2===0?5:4} x={x*9-2} y="-15" fill={lamp} opacity={x===0?1:.78}/>)}
      <path d="M-38 0H38M-38-6H38" fill="none" stroke={shade} strokeWidth="2.6"/>
      <path d={roof} transform="translate(0 -8)" stroke={lamp} strokeOpacity=".46" strokeWidth="1.6"/>
      <path d="M-57-30Q-37-14-1-44Q34-15 57-30Q22-11 0-19Q-35-10-57-30" fill="white" opacity=".13"/>
      <path d="M-49-20V-9M49-20V-9" stroke={shade} strokeWidth="2"/>
      <path d="M-49-14L-46-9L-49-2L-52-9ZM49-14L46-9L49-2L52-9Z" fill={lamp}/>
      {i===levels-1&&<path d="M-4-49L0-77L4-49Z"/>}
    </g>)}
  </g>
}
function HangingLamp({x,y,s}:{x:number;y:number;s:number}){
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0-220V65" stroke="#6b2534" strokeWidth="2.6"/>
    <circle r="60" fill="url(#lantern-glow)"/><rect x="-10" y="-28" height="56" width="20" fill="#6d2632"/>
    <rect x="-23" y="-23" width="46" height="46" rx="19" fill="url(#festival)" stroke="#ffcc5f" strokeWidth="2"/>
    <ellipse rx="13" ry="23" stroke="#ffe785" fill="none" strokeWidth="1.4"/>
    <path d="M0-23V23M-10-28H10M-10 28H10" stroke="#fff09d" strokeWidth="2.1"/>
    <path d="M0 35L7 64H-7Z" fill="#ed5942"/><circle cy="34" r="4" fill="#ffda5e"/>
  </g>
}
function Scene({index:i}:{index:number}){
  const [top,sky,haze,ridge,mount,wood,leaves,dark,lamp,water]=color[i]
  const id=views[i],night=i===2,evening=i===1
  return <>
    <linearGradient id={`air-${id}`} x1="0" y1="0" x2=".18" y2="1"><stop stopColor={top}/><stop offset=".36" stopColor={sky}/><stop offset=".63" stopColor={haze}/><stop offset="1" stopColor={water}/></linearGradient>
    <linearGradient id={`mtn-${id}`} x1="0" y1="0" x2=".08" y2="1"><stop stopColor={mount}/><stop offset="1" stopColor={haze}/></linearGradient>
    <linearGradient id={`lake-${id}`} x2="0" y2="1"><stop stopColor={haze}/><stop offset=".26" stopColor={water}/><stop offset="1" stopColor={wood}/></linearGradient>
    <symbol id={`cover-${id}`} viewBox="0 0 480 320" preserveAspectRatio="xMidYMid slice">
      <rect width="480" height="320" fill={`url(#air-${id})`}/>
      <g transform={night?'translate(335 87)':evening?'translate(178 103)':'translate(284 92)'}>
        <circle r="128" fill="url(#lantern-glow)" opacity={night?.45:1}/>
        <circle r="54" fill={night?'#eaf9ff':'#fff4bd'}/>
        <circle r="64" fill="none" stroke={night?'#fff0cb':'#fff9d0'} strokeOpacity=".46" strokeWidth="1.1"/>
        <circle r="59" fill="none" stroke="#fff5c1" strokeDasharray="1 7" strokeWidth="2"/>
        {night&&<path d="M-41-14A34 26 0 1 0 31-40Q-20-57-41-14" fill="#86baf8" opacity=".19"/>}
      </g>
      <g opacity={night?.97:.72} fill={night?'#bdedff':'#fffada'}>
        {Array.from({length:night?78:19},(_,k)=><circle key={k} cx={(k*133+25)%479} cy={(k*43+5)%171} r={k%6===0?1.8:.92}/>)}
        {night&&<path d="M29 114L240 14L124 74ZM120 79L242 27L177 58ZM378 72L478 2V6Z" fill="#d1fcff" opacity=".65"/>}
      </g>
      <path d={far} fill={ridge} opacity={night?.85:.46} transform={night?'translate(0 32)':'translate(0 7)'}/>
      {night&&<path d="M188 167L229 116L245 86L254 85L283 126L292 122L304 127L276 126L261 114L270 144L245 111L227 135L226 128ZM384 124L397 97L429 122L411 116L404 123L397 109Z" fill="#b2c9f9"/>}
      <path d={mist} fill={night?'#aee1ff':'#fffddc'} opacity={night?.4:.73}/>
      <path d="M-6 65L28 90L50 126L80 107L112 150L142 138L159 161L185 172L222 135L252 173L281 158L313 141L333 157L373 120L389 134L414 92L429 99L451 58L486 35V235H-4Z" fill={`url(#mtn-${id})`}/>
      <path d="M2 79L28 100L17 113L37 123L43 142L8 125ZM415 112L430 102L450 66L438 99L442 115L419 129L407 154L385 168Z" fill={wood} opacity=".28"/>
      <path d={mist} transform="translate(0 54)" fill={haze} opacity=".82"/>
      <path d="M0 198Q62 172 94 194Q194 221 233 208Q356 173 468 201L481 193V322H0Z" fill={`url(#lake-${id})`}/>
      <g fill="none" stroke={lamp} strokeLinecap="round" strokeWidth="1.55" opacity=".78">
        {Array.from({length:24},(_,k)=><path key={k} d={`M${(k*173+21)%477} ${201+k*4}h${(k*11+13)%76+2}`}/>)}</g>
      <path d="M-8 120L5 107L40 157L48 155L59 164L102 158L121 169L140 175L184 188L154 199L163 206L37 212L-6 247ZM490 142L431 157L412 139L372 140L347 157L342 164L309 190L319 197L445 200L433 217L481 239Z" fill={mount}/>
      {[[8,106,1.16],[34,147,.38],[44,165,.62],[128,178,.33],[143,178,.45],[345,167,.41],[363,156,.55],[438,155,.49],[461,154,.73]].map(([x,y,s],k)=><path key={k} d={pine} transform={`translate(${x} ${y+8}) scale(${s})`} fill={mount}/>)}
      <g transform={night?'translate(94 166) scale(.83)':evening?'translate(383 150) scale(.77)':'translate(93 164) scale(.75)'}><Tower lamp={lamp} shade={wood} levels={evening?4:3}/></g>
      <g transform={evening?'translate(84 169) scale(.44)':'translate(399 148) scale(.4)'} opacity=".94"><Tower lamp={lamp} shade={mount} levels={2}/></g>
      <path d="M-8 151L33 172L91 160L108 164L107 174L77 189L40 195L63 198L120 207L182 226L48 223L-8 246ZM502 114Q470 168 397 172L378 197L427 191L394 200L487 218Z" fill={wood}/>
      <path d="M-10 197Q29 186 37 174M0 202Q36 196 42 185M409 214Q442 209 479 215M17 229H111M375 210H394" stroke={lamp} strokeWidth="1.8" fill="none"/>
      {!night&&[[192,61,.6],[222,49,.39],[219,73,.32],[162,83,.37],[320,121,.28]].map(([x,y,s],n)=><path key={n} d={bird} fill={wood} transform={`translate(${x} ${y}) scale(${s})`}/>)}
      {!evening&&<g transform={night?'translate(465 -18) scale(-.82 .82)':'translate(-7 -5)'} fill={wood}>
        <path d="M0 141Q11 61 60 2H40Q8 46 0 71ZM4 41L119 14L191 17L120 10L0 27ZM49 22L78 53L132 67L80 49Z"/>
        {[[26,55,27,.65],[66,23,31,.8],[110,12,24,1.07],[20,97,6,.58],[128,65,-13,.45],[161,15,-7,.53]].map(([x,y,a,s],n)=><path key={n} d={bamboo} transform={`translate(${x} ${y}) scale(${s}) rotate(${a})`} fill={n%2?wood:mount}/>)}
      </g>}
      {evening&&<g>
        <path d="M0 0Q160 56 355-19M59-20Q245 54 487-14" fill="none" stroke={dark} strokeWidth="3"/>
        {[[44,60,1.03],[99,86,.65],[135,47,.34],[175,60,.27],[204,41,.26],[270,42,.3],[319,59,.4],[411,42,.54],[459,93,.98]].map(([x,y,s],n)=><HangingLamp x={x} y={y} s={s} key={n}/>)}</g>}
      <path d="M-6 232L44 242L71 261L87 253L130 268L155 291L238 282L320 285L357 263L391 261L416 233L455 221L484 214V325H-3Z" fill={dark}/>
      <path d="M-9 243Q59 248 93 312M23 321Q45 240 73 231M503 304Q409 276 393 213M439 308Q481 233 478 161" fill="none" stroke={wood} strokeWidth="7"/>
      {Array.from({length:32},(_,k)=>{
        const n=k%16,x=(n*37)%117,y=224+(n*59)%103
        return <path key={k} d={leaf} transform={`translate(${k<16?x:480-x} ${y}) rotate(${k*53}) scale(${.33+(k%6)*.13})`} fill={[mount,leaves,water,lamp][k%4]} opacity={n%2?.83:1}/>
      })}
      {[[103,210,.9],[149,115,.56],[332,83,.68],[359,211,.94],[108,245,.53],[390,242,.68],[82,69,.6],[286,55,.66],[183,261,.87]].map(([x,y,s],n)=><path key={n} d={star} transform={`translate(${x} ${y}) scale(${s})`} fill="#fff9cf"/>)}
    </symbol>
  </>
}

function Valley(){
  return <symbol id="valley" viewBox="0 0 1440 900" preserveAspectRatio="none">
    <rect width="1440" height="900" fill="url(#pale-air)"/>
    <circle cx="1160" cy="214" r="134" fill="#fff9db" opacity=".95"/>
    <g fill="none" stroke="#f7f9e6" strokeWidth="2" opacity=".93">
      <circle cx="1160" cy="214" r="156" strokeDasharray="2 10"/><circle cx="1160" cy="214" r="169"/>
    </g>
    <g opacity=".54">
      <path d={far} transform="translate(0 13) scale(3 3.3)" fill="#b6d5c8"/>
      <path d={mist} transform="translate(0 -170) scale(3 3)" fill="#ffffea"/>
      <path d="M0 202L41 247L75 224L176 369L202 352L368 470L535 404L806 568L1030 381L1143 401L1193 341L1270 370L1334 232L1356 217L1384 294L1440 197V698H0Z" fill="url(#pale-cliff)"/>
      <path d="M112 376L147 335L207 400L172 389L100 424ZM1298 388L1336 253L1351 237L1322 353Z" fill="#78aba4"/>
      <path d={mist} transform="translate(0 9) scale(3 3)" fill="#fffff4"/>
      <path d="M0 514L69 551L133 522L254 600L504 551L762 629L1102 573L1215 615L1243 547L1346 515L1440 336V900H0Z" fill="url(#pale-cliff)"/>
      <path d={mist} transform="translate(0 178) scale(3 3)" fill="#ffffef"/>
      <g transform="translate(123 558) scale(1.14)"><Tower shade="#487d75" lamp="#ffefa7" levels={4}/></g>
      <g transform="translate(1387 497) scale(.77)"><Tower shade="#54857f" lamp="#ffffda" levels={2}/></g>
      <path d="M0 490L34 566L140 548L196 565L206 577L143 609L125 700L44 719L11 753L0 713ZM1440 424L1400 480L1357 497L1347 565L1280 598L1212 616L1178 710L1440 677Z" fill="url(#near-cliff)"/>
      {[[9,543,1.64],[58,577,.78],[180,576,.54],[1421,483,.89],[1338,572,1.12],[1308,598,.79],[1255,617,.65]].map(([x,y,s],n)=><path key={n} d={pine} transform={`translate(${x} ${y}) scale(${s})`} fill="#367578"/>)}
      <path d={mist} transform="translate(0 337) scale(3 3)" fill="#ffffec"/>
      <path d="M0 761Q200 727 413 753T693 850Q1256 722 1440 660V910H0Z" fill="url(#lake-edge)"/>
    </g>
    {[[89,179,.75],[133,163,.47],[162,194,.33],[1271,161,.57],[1319,190,.82],[1242,199,.37]].map(([x,y,s],n)=><path key={n} d={bird} transform={`translate(${x} ${y}) scale(${s})`} fill="#709594"/>)}
    <g opacity=".59" fill="#3c796e">
      <path d="M0 175L43 99L12 156L114 12L147 0H128L64 58L79 28L0 139ZM28 95L189 65L212 46L177 61Z"/>
      {[[38,93,46,1.1],[77,63,-14,1.6],[193,58,38,1.3],[134,70,67,1],[0,179,19,.82],[6,118,12,1.1],[270,19,0,.7]].map(([x,y,a,s],n)=><path key={n} d={bamboo} transform={`translate(${x} ${y}) rotate(${a}) scale(${s})`} opacity={n%2?.55:1}/>)}</g>
    <g fill="#c69952" opacity=".72">
      <path d="M1442 144Q1414 111 1362 83L1253 55L1369 78L1393 85L1342 18L1420 94L1441 115Z"/>
      {Array.from({length:17},(_,n)=><path key={n} d={leaf} transform={`translate(${1241+(n*83)%212} ${67+(n*37)%49}) rotate(${n*63}) scale(${1.08+(n%5)*.13})`} fill={n%2?'#dba863':'#bea365'}/>)}
    </g>
    <path d="M0 860Q160 745 396 828T771 832T1042 870T1445 710V905H-2Z" fill="#66a69b" opacity=".24"/>
    <g fill="none" stroke="#ecf1d8" strokeWidth="1.45" opacity=".82">
      {[0,9,36,42,64].map(d=><path key={d} transform={`translate(0 ${d})`} d="M-21 779Q126 733 304 811T798 854T1066 863T1464 688"/>)}</g>
    <rect width="1440" height="900" fill="url(#lobby-halo)"/>
  </symbol>
}
export const LandscapeLibrary=memo(function LandscapeLibrary(){
  return <svg width="0" height="0" style={{position:'absolute'}} aria-hidden="true"><defs>
    <radialGradient id="lantern-glow"><stop stopColor="#fff6cd"/><stop offset=".34" stopColor="#fff4b5" stopOpacity=".77"/><stop offset="1" stopColor="#ffe481" stopOpacity="0"/></radialGradient>
    <radialGradient id="festival"><stop stopColor="#ffe185"/><stop offset=".77" stopColor="#fc6a29"/><stop offset="1" stopColor="#cb3032"/></radialGradient>
    <radialGradient id="lobby-halo" r=".65"><stop stopColor="#fff9ed"/><stop offset="1" stopColor="#fffbe8" stopOpacity="0"/></radialGradient>
    <linearGradient id="pale-air" x2=".12" y2="1"><stop stopColor="#b6e0dd"/><stop offset=".25" stopColor="#f9f4d9"/><stop offset=".76" stopColor="#faf7e9"/><stop offset="1" stopColor="#d8ece0"/></linearGradient>
    <linearGradient id="pale-cliff" x2="0" y2="1"><stop stopColor="#5b9f96"/><stop offset=".78" stopColor="#fffdef"/></linearGradient>
    <linearGradient id="near-cliff" x2="0" y2="1"><stop stopColor="#2c6360"/><stop offset=".89" stopColor="#a1cbc0"/></linearGradient>
    <linearGradient id="lake-edge" x2="0" y2="1"><stop stopColor="#5c9b92"/><stop offset="1" stopColor="#bde1d9"/></linearGradient>
    <Valley/>{views.map((v,i)=><Scene key={v} index={i}/>)}
  </defs></svg>
})
export function ValleyView(){return <svg viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true"><use href="#valley"/></svg>}
export function Cover({kind}:{kind:Game}){return <svg className="scenery" viewBox="0 0 480 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href={`#cover-${kind}`}/></svg>}
export const Backdrop=memo(function Backdrop({table=false}:{table?:boolean}){
  const src=useImages().images.background
  return <div aria-hidden="true" className={'window-art'+(table?' table-wash':'')+(src?' photo-wash':'')}>{src?<img alt="" src={src}/>:<ValleyView/>}</div>
})
