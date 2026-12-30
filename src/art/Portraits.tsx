import {memo} from 'react'
import {useImages} from './Images'

// The same nine vector illustrations are reused on the rail, the score sheet,
// and the room invitation. Coordinates are in a 128 × 128 portrait frame.
const palette=[
  ['#142735','#254958','#518584','#43b997','#066951','#afecd7','#e2faf3'],
  ['#482034','#9f3834','#ec7443','#ffb32f','#ba3d2a','#ffb074','#fff2b7'],
  ['#5b6689','#bdcfe8','#fff8ff','#3aadf9','#4375ab','#9ed1ec','#ecf9ff'],
  ['#121d3b','#29355c','#577fa7','#6abcf2','#1d576d','#75b2c4','#cff7f5'],
  ['#261938','#552c4c','#a15a61','#fa9c54','#a02d54','#e68b70','#ffebbe'],
  ['#122c47','#167488','#48c9ba','#33e1e7','#285572','#78d4d2','#e4fff5'],
  ['#773453','#df6a7d','#ffb89d','#d4506e','#9d3954','#ec8b93','#fff0ce'],
  ['#291c30','#684239','#ba7844','#eea032','#4b5651','#e8b060','#fff0bc'],
  ['#201939','#503069','#8763b3','#b994fa','#493770','#9894df','#f1e6ff'],
]
const gold='url(#gilded-pin)'
const mirror='translate(128 0) scale(-1 1)'
const jewel='M0-8Q.8-.8 6 0Q.8.8 0 8Q-.8.8-6 0Q-.8-.8 0-8Z'
const fringe=[
  'M19 77C9 33 25 6 62 6C94 4 116 22 109 70Q96 60 93 37Q92 54 102 65Q78 59 71 31Q55 52 32 57Q48 45 46 35C38 55 24 59 19 77Z',
  'M21 78L10 47L19 52L7 30L25 34L14 17L40 17L31 6L53 10L60 -4L69 10L94 2L88 12L114 12L105 26L122 24L107 45L116 44L101 77L97 49L86 56L88 35Q75 54 53 61L63 40L30 59L33 44Z',
  'M20 76C3 19 46 0 71 7C95 6 116 30 105 68Q92 56 85 36Q84 49 89 53Q65 49 54 27C56 45 44 55 36 58L40 44Q27 59 20 76Z',
  'M23 79Q8 54 16 32L6 35Q17 18 38 14L27 9Q45 4 60 8Q88-2 102 16L117 12L108 24Q119 43 103 75L98 51L87 62Q99 51 87 33C76 54 53 59 41 58Q63 43 65 30C53 51 32 51 22 64L31 48Z',
  'M19 68Q11 12 64 7Q118 12 109 68L100 59L91 39L91 54L78 51L74 34L73 52Q66 54 54 52L50 27L48 50L30 53L34 37Z',
  'M22 74Q4 48 18 32Q9 26 7 16Q23 26 36 14Q56-1 72 11Q90-2 107 19L101 17Q119 29 115 54L107 49L103 79L98 45Q91 53 77 57Q85 44 82 35C72 50 71 54 65 64Q50 51 48 34L39 55L36 42Z',
  'M19 74Q-2 38 24 23Q35 4 62 8Q92-1 108 23Q123 44 104 72L98 46Q92 58 74 60Q89 48 78 30Q72 54 47 59Q65 44 55 27Q52 47 30 56L34 42Z',
  'M21 76Q10 38 16 31L5 28Q17 24 26 18L15 14L43 12L40 3L62 11L77-3L82 13Q97 11 109 4L103 19L121 21Q108 29 109 38L118 40L104 70L93 38L93 50Q81 42 77 26C70 43 58 46 40 53L48 38L31 49Z',
  'M18 79Q3 16 53 9Q80-3 102 21Q121 40 108 81L98 54L90 37L91 55C78 51 71 40 69 30Q62 55 41 64Q51 51 49 39C40 54 23 56 18 79Z',
]
const longHair='M15 59C8 87 12 103 -8 116Q9 118 20 106L9 134H110L104 106Q119 125 132 113C114 104 119 75 111 48Z'
const shortHair='M17 39C5 64 26 72 9 85L24 84L15 105L35 92L32 110L48 98L57 118L71 106L97 114L91 96L115 102L106 82L120 84C105 68 119 47 102 35Z'
function Blossom({x,y,s,color}:{x:number;y:number;s:number;color:string}){
  return <g transform={`translate(${x} ${y}) scale(${s}) rotate(12)`}>
    {[0,72,144,216,288].map(a=><g key={a} transform={`rotate(${a})`}>
      <path d="M0 1C-14-8-6-19 0-14C7-20 13-6 0 1Z" fill={color} stroke="#ffe4b5" strokeWidth=".8"/>
      <path d="M0 2L-2-9L0-6L2-10Z" fill="#fff7c7"/>
    </g>)}<circle r="4" fill={gold}/><circle r="1.7" fill="#ffd783"/>
  </g>
}
function Trinket({i}:{i:number}){
  const [,hair,light,iris,cloth]=palette[i]
  if(i===0)return <g><path d="M11 66Q-2 46 14 20Q27 40 11 66M15 55Q21 27 49 19Q47 36 15 55M9 48Q8 23 25 11Q30 35 9 48" fill={gold}/>
    <path d="M11 58Q12 25 26 21Q23 44 11 58M19 55Q29 36 41 34Q37 51 19 55" fill="#45c397" stroke="#e8db90"/>
    <Blossom x={20} y={50} s={.68} color="#fffbd8"/><circle cx="19" cy="51" r="3.2" fill="#28ae85"/>
    <path d="M14 58Q6 79 15 95M19 59Q9 82 25 100" fill="none" stroke={gold} strokeWidth="1.6"/>
    <path d="M8 103L14 90L20 102L15 116Z" fill="#6deed0" stroke={gold} strokeWidth="2"/></g>
  if(i===1||i===7)return <g>
    <path d="M15 43L35 32L21 50L7 56Z" fill={gold}/><path d="M14 47L23 44L14 56L4 60Z" fill={cloth} stroke="#f3c375"/>
    <path d={i===1?'M77 17L85 10L84 17L100 11L90 22L73 28Z':'M91 26L117 11L99 29L122 25L101 35Z'} fill="#ffdfa0"/>
    <path d="M100 79L102 91" stroke="#ffe195" strokeWidth="2"/><path transform="translate(102 94)" d={jewel} fill={iris} stroke="#ffe49d"/>
    {i===1&&<path d="M28 82L37 80L32 84L38 85L31 88Z" fill="#ce4835"/>}
    {i===7&&<path d="M15 42Q22 22 52 24Q17 36 24 62Z" fill={hair}/>}
  </g>
  if(i===2)return <g><path d="M99 49L114 15L116 36L127 28L117 49L126 49L106 58Z" fill="#ecfcff" stroke="#819fc9"/>
    <g transform="translate(103 46)" stroke="#fff" strokeWidth="2.4" fill="none">{[0,60,120,180,240,300].map(a=><path key={a} transform={`rotate(${a})`} d="M0 0V-15M-5-12L0-8L6-12"/>)}</g>
    <path transform="translate(103 46) scale(1.3)" d={jewel} fill={iris} stroke="#fff"/>
    <path d="M110 53V84M115 55V74" stroke="#fff" strokeDasharray="1 3" strokeWidth="2"/><path d="M110 75L115 87L110 99L105 87Z" fill="#4bbafa" stroke="#fff"/></g>
  if(i===3||i===5)return <g transform={i===5?mirror:undefined}>
    <path d="M105 56L101 29L107 33L118 9L120 21L114 33L125 24L119 39L109 42L118 43Z" fill={i===3?'#e9ffff':gold} stroke="#97d8d5" strokeWidth="1"/>
    <path d="M99 70Q105 49 115 24" fill="none" stroke="#c18543" strokeWidth="1.4"/>
    <path d="M101 53L109 46L115 54L106 62Z" fill={cloth} stroke={gold} strokeWidth="2.5"/>
    <path d="M105 59L110 86L120 102L112 98L111 109L105 85Z" fill={iris}/><circle cx="108" cy="54" r="2.6" fill="#d5fff9"/></g>
  if(i===4)return <g>{[0,1].map(n=><g key={n} transform={n?mirror:undefined}>
    <path d="M8 35L3 16L24 27L42 13L29 34L35 45L18 37L5 62Z" fill="#bd3042" stroke={gold} strokeWidth="1.2"/>
    <circle cx="19" cy="31" r="8" fill={gold}/><path d="M15 36Q12 51 16 67" stroke="#fcdf80" fill="none" strokeWidth="1.6"/>
    <path d="M14 54L20 63L15 76L9 65Z" fill="#dd3c42" stroke={gold} strokeWidth="2"/>
    <Blossom x={27} y={26} s={.44} color="#ff845f"/></g>)}</g>
  if(i===6)return <g><path d="M12 68Q13 35 2 21Q24 27 22 42Q36 16 63 15Q46 39 15 56" fill="#488474" stroke="#ffeeab"/>
    <Blossom x={25} y={42} s={1.06} color="#fff1e6"/><Blossom x={13} y={59} s={.59} color="#e94461"/><Blossom x={43} y={31} s={.53} color="#fc644d"/>
    <path d="M17 61Q14 74 19 99" stroke="#ffe4bb" strokeDasharray="1 3" strokeWidth="2" fill="none"/><path d={jewel} transform="translate(19 99)" fill="white"/></g>
  return <g><path d="M100 62Q105 19 124 10Q126 39 100 62" fill={light}/><path d="M106 23A20 20 0 1 0 120 53Q85 53 106 23" fill={gold} stroke="#fbe0ac"/>
    <path transform="translate(109 39) scale(1.5)" d={jewel} fill="#fff0a7"/><path d="M102 60L106 82M108 59L117 78" stroke="#ffefaa" strokeWidth="1.4"/>
    <path transform="translate(106 87) scale(1 1.4)" d={jewel} fill={gold}/></g>
}
function Eyes({i,sharp}:{i:number;sharp:boolean}){
  const [ink,,,iris]=palette[i]
  const path=sharp?'M32 63Q41 59 55 67C51 76 35 77 32 63Z':'M32 65Q42 55 55 65C56 85 31 84 32 65Z'
  return <><clipPath id={`eye-cut-${i}`}><path d={path}/></clipPath>{[0,1].map(n=><g transform={n?mirror:undefined} key={n}>
    <path d={sharp?'M32 51Q36 50 56 57L55 60Q35 53 30 55Z':'M32 55Q40 49 54 54L54 56Q42 52 32 55'} fill={ink}/>
    <path d={path} fill="#fffafd" stroke="#cf9994" strokeWidth=".6"/>
    <g clipPath={`url(#eye-cut-${i})`}>
      <ellipse cx="45" cy="69" rx="8.45" ry="11" fill={`url(#iris-${i})`} stroke={ink} strokeWidth="1.3"/>
      <ellipse cx="45" cy="68" rx="3.6" ry="7" fill={ink}/>
      <path d="M38 71Q46 79 52 71Q46 85 38 71" fill={iris}/>
      <path d="M31 66L56 69V57H32Z" fill={ink} opacity=".31"/>
      <circle cx={n?48:41} cy={sharp?65:64.7} r={sharp?1.9:2.6} fill="white"/>
      <path d={jewel} transform={`translate(${n?42:49} ${sharp?71:74}) scale(.35)`} fill="#ffface"/>
      <circle cx="44" cy="75.5" r=".95" fill="#fffedf"/>
    </g>
    <path d={sharp?'M26 58Q32 60 37 60Q45 59 56 67Q40 62 33 66Z':'M26 58L33 61Q45 53 56 66Q39 57 32 69L31 66L27 65L30 64Z'} fill={i===2?'#414064':ink}/>
    {!sharp&&<path d="M29 57L35 61L32 63ZM34 74Q35 77 40 79L35 78Z" fill={ink}/>}
    <path d={sharp?'M37 73Q39 75 46 75':'M37 78Q41 81 48 79'} stroke="#bb817b" fill="none" strokeWidth=".95"/>
  </g>)}</>
}
const locks=[
  'M22 45C6 76 38 91 19 118Q43 105 27 73L30 49Z',
  'M18 39L28 47L25 82L20 65L12 72Z',
  'M26 32C5 53 27 98 4 124Q34 112 27 60L35 49Z',
  'M26 35C15 44 11 60 25 85L26 63L35 37Z',
  'M19 39C12 71 24 86 17 127Q31 117 27 53L33 24Z',
  'M22 31C-6 51 42 65 16 85Q31 84 27 54L38 39Z',
  'M30 41C-10 70 48 83 13 106Q36 104 31 89C36 72 18 70 38 38Z',
  'M31 30L19 44L21 74L26 58Z',
  'M26 33C0 73 39 92 7 124Q43 114 30 69L34 38Z',
]
function Character({i}:{i:number}){
  const [ink,hair,light,iris,cloth,sky,silk]=palette[i]
  const sharp=i%2===1
  const h=`url(#hair-${i})`,shade=`url(#skin-${i===7?'sun':'rose'})`
  const tilt=[-4,4,-2,1,3,-3,6,-5,2][i]
  return <>
    <linearGradient id={`hair-${i}`} x1=".25" y1="0" x2=".72" y2="1"><stop stopColor={light}/><stop offset=".35" stopColor={hair}/><stop offset="1" stopColor={ink}/></linearGradient>
    <linearGradient id={`iris-${i}`} x2="0" y2="1"><stop stopColor={ink}/><stop offset=".48" stopColor={ink}/><stop offset=".85" stopColor={iris}/><stop offset="1" stopColor={silk}/></linearGradient>
    <linearGradient id={`robe-${i}`} x1="0" y1="0" x2=".75" y2="1"><stop stopColor={sky}/><stop offset=".5" stopColor={cloth}/><stop offset="1" stopColor={ink}/></linearGradient>
    <radialGradient id={`light-${i}`} cx=".35" cy=".63" r=".85"><stop stopColor="#fff8d2"/><stop offset=".52" stopColor={sky}/><stop offset="1" stopColor={cloth}/></radialGradient>
    <symbol id={`player-${i}`} viewBox="0 0 128 128">
      <rect width="128" height="128" fill={`url(#light-${i})`}/>
      <path d="M-4 46L61 0H47L0 34ZM67 128L130 76V84L78 128Z" fill={silk} opacity=".52"/>
      <circle cx="64" cy="65" r="60" fill="none" stroke="#fff2bc"/><circle cx="64" cy="65" r="56" fill="none" stroke="#fff8db" strokeDasharray="2 5"/>
      <g transform={`rotate(${tilt} 64 70)`} strokeLinejoin="round" strokeLinecap="round">
        <path d={sharp?shortHair:longHair} fill={h} stroke={ink} strokeWidth="1.5"/>
        {(i===0||i===1||i===4||i===6||i===7)&&<g fill={h} stroke={ink} strokeWidth="1.2">
          <circle cx={i===4?19:86} cy={i===4?27:19} r="20"/>
          {i===4&&<circle cx="109" cy="27" r="20"/>}
          {i===1&&<path d="M86 16Q129-14 128 31L116 21L129 65L100 40Z"/>}
        </g>}
        {!sharp&&<g stroke={light} fill="none" strokeWidth="1.2" opacity=".76"><path d="M18 42Q22 111-6 123M24 74Q22 100 16 108M109 55Q105 99 128 107M103 42Q100 115 123 126"/></g>}
        <path d="M53 86V105L31 113L65 137L102 111L75 105V86" fill={shade}/><path d="M52 91V106L68 114L76 100Z" fill="#c9766e" opacity=".48"/>
        <path d="M-5 141Q3 117 26 112L38 99L64 120L90 99L105 112Q125 115 135 145Z" fill={`url(#robe-${i})`} stroke={ink} strokeWidth="1.8"/>
        {[0,1].map(n=><g key={n} transform={n?mirror:undefined}>
          <path d="M21 115L27 111L41 119L49 118L60 135L29 120L9 131Z" fill={light} opacity=".6"/>
          <path d="M64 123L40 102L36 109L59 132L64 126" fill={silk} stroke={gold} strokeWidth="1.7"/>
          <path d="M28 104L33 112L58 130L48 131Z" fill={gold}/>
          <path d="M62 124L30 111L19 135" stroke={gold} strokeWidth="1.25" fill="none"/>
          <path d="M26 64C11 53 12 85 30 82" fill={shade} stroke="#aa6960" strokeWidth="1.35"/>
          <path d="M20 68L25 74L22 77" fill="none" stroke="#bf786b" strokeWidth="1.6"/>
        </g>)}
        {(i===1||i===5||i===8)&&<path d="M28 108L37 94Q65 112 98 94L93 111L55 126L80 127L64 141L28 116L3 115Z" fill={cloth} stroke={gold} strokeWidth="1.6"/>}
        <path d="M58 124L64 116L70 124L64 135Z" stroke={gold} strokeWidth="2" fill={iris}/>
        <path d={sharp?'M23 49Q22 6 62 10Q104 12 105 49L99 82Q98 93 70 108L64 110L57 108Q30 93 29 82Z':'M23 56Q21 9 64 10Q106 11 105 56C104 89 95 96 70 106Q64 109 58 106C30 95 25 83 23 56Z'} fill={shade} stroke="#9a5556" strokeWidth="1.4"/>
        <path d="M25 58Q29 90 52 100Q23 88 25 58M99 52Q102 78 86 92Q109 82 102 51" fill="#dd7678" opacity=".4"/>
        <path d="M64 77L61 82L66 83" fill="#d97a68" opacity=".6"/>
        <path d={['M56 90Q64 96 72 90','M55 89Q66 94 75 87Q69 98 55 89','M59 91Q64 93 69 91','M56 91Q60 89 71 91','M56 90Q63 93 72 90Q64 102 56 90','M55 91Q64 96 73 89','M56 89Q65 92 73 89Q64 103 56 89','M54 88Q59 94 72 90','M58 91Q66 95 72 89'][i]} fill={[1,4,6].includes(i)?'#ef786d':'none'} stroke="#9f4e52" strokeWidth="1.5"/>
        <path d="M61 96H65" stroke="#fff" strokeWidth="1.5"/>
        {[0,1].map(n=><g key={n} transform={n?mirror:undefined} opacity={sharp?.44:.82}>
          <ellipse cx="36" cy="82" rx="13" ry="6" fill="url(#blush)"/><path d="M34 81L33 83M38 81L37 83M42 81L41 83" stroke="#f59686" strokeWidth=".92"/>
        </g>)}
        <Eyes i={i} sharp={sharp}/>
        {(i===0||i===2||i===8)&&<path d={jewel} transform="translate(64 50) scale(.52 .78)" fill={i===8?'#b65d79':iris}/>}
        <path d={fringe[i]} fill="#bd4f52" opacity=".2" transform="translate(0 4)"/>
        {[0,1].map(n=><g key={n} transform={n?mirror:undefined}>
          <path d={locks[i]} fill={h} stroke={ink} strokeWidth="1.2"/>
          <path d="M18 37Q13 54 21 62Q18 54 24 41" fill={light} opacity=".82"/>
        </g>)}
        <path d={fringe[i]} fill={h} stroke={ink} strokeWidth="1.35"/>
        <path d="M24 35C28 24 43 16 58 15Q42 20 37 28L43 26L32 35L34 29L27 38L28 33ZM71 15Q90 13 99 28L91 21L93 26L85 20L85 23Z" fill={light} opacity=".83"/>
        <path d="M45 15Q33 22 31 27M53 13L48 15M95 25L99 30" fill="none" stroke={silk} strokeWidth="1.8" opacity=".88"/>
        <path d={sharp?'M64 11Q65 25 47 40Q67 27 64 11M84 21L96 47L93 31Z':'M67 11Q55 16 53 32Q57 18 67 11M88 17Q96 22 94 41Q100 24 88 17'} fill={ink} opacity=".56"/>
        <Trinket i={i}/>
      </g>
      <path transform="translate(9 94) scale(.62)" fill="#fffdd9" d={jewel}/><path transform="translate(119 60) scale(.46)" fill="#fffdd9" d={jewel}/>
    </symbol>
  </>
}
export const PortraitLibrary=memo(function PortraitLibrary(){
  return <svg width="0" height="0" style={{position:'absolute'}} aria-hidden="true"><defs>
    <linearGradient id="gilded-pin" x1=".12" y1="0" x2=".78" y2="1"><stop stopColor="#b37030"/><stop offset=".3" stopColor="#fff5a5"/><stop offset=".63" stopColor="#e9a74d"/><stop offset="1" stopColor="#fff4be"/></linearGradient>
    <radialGradient id="skin-rose" cx=".51" cy=".72" r=".58"><stop stopColor="#fff7e7"/><stop offset=".51" stopColor="#ffe2c9"/><stop offset="1" stopColor="#f4a693"/></radialGradient>
    <radialGradient id="skin-sun" cx=".52" cy=".65" r=".6"><stop stopColor="#ffd4a1"/><stop offset=".54" stopColor="#edb183"/><stop offset="1" stopColor="#b86353"/></radialGradient>
    <radialGradient id="blush"><stop stopColor="#ff9889"/><stop offset="1" stopColor="#ffa88f" stopOpacity="0"/></radialGradient>
    {palette.map((_,i)=><Character key={i} i={i}/>)}
  </defs></svg>
})
export function DefaultPortrait({seat}:{seat:number}){
  return <svg viewBox="0 0 128 128" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href={`#player-${seat%9}`}/></svg>
}
export const Portrait=memo(function Portrait({seat,src}:{seat:number;src?:string}){
  const custom=useImages().images[`face-${seat}`]
  if(src)return <img src={src} alt="" className="model-mark"/>
  if(custom)return <img src={custom} alt="" className="user-picture"/>
  return <DefaultPortrait seat={seat}/>
})
