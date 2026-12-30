import { memo } from 'react'
import { face, tileName, type Tile } from '../game/tiles'

const black = '#201f1c', red = '#c82824', blue = '#205bb0', green = '#13804b'
const numbers = [
  'M3 16 Q21 15 39 14',
  'M8 7 Q20 7 34 6 M3 26 Q21 24 39 25',
  'M6 5 Q20 5 36 4 M10 16 L32 15 M3 27 Q19 26 39 26',
  'M5 6 L6 28 M6 6 L37 5 L36 28 M16 7 Q17 16 11 20 M25 7 V16 Q25 19 31 18 M6 26 L36 25',
  'M6 5 L35 4 M19 7 L14 26 M8 15 L31 14 L30 26 M3 27 L39 26',
  'M18 3 L23 7 M3 13 Q19 12 39 12 M15 18 Q12 24 6 28 M26 18 Q33 22 36 28',
  'M3 16 L39 10 M17 3 L17 22 Q17 27 22 27 L30 27 Q35 27 35 21',
  'M15 9 Q14 21 4 28 M22 4 L26 4 Q29 21 38 27',
  'M5 12 L29 10 L27 24 Q27 28 31 28 L35 28 Q39 28 39 22 M17 3 Q17 23 5 29',
]

function Wan({ n }: { n: number }) {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={numbers[n - 1]} stroke={black} strokeWidth={n === 4 || n === 5 ? 4.8 : 5.6} transform="translate(9 7)" />
    <g transform="translate(8 43) scale(1 .90)" stroke={red} strokeWidth="3.95">
      <path d="M3 5 Q21 5 41 4 M14 1 L15 9 M31 1 L29 9 M8 12 L9 26 M9 12 L36 11 L35 25 M11 18 L34 18 M9 25 L35 24 M22 12 L22 37 M5 30 L6 43 M5 30 Q21 29 39 29 L38 42 L33 41 M12 38 L30 36 M28 33 L32 39"/>
    </g>
  </g>
}

const dotColors = [green, blue, red]
const dotPatterns: number[][][] = [[],
  [[30,23,0],[30,62,1]],
  [[16,17,1],[30,42,2],[44,67,0]],
  [[16,24,1],[44,24,0],[16,60,0],[44,60,1]],
  [[16,18,1],[44,18,0],[30,42,2],[16,66,0],[44,66,1]],
  [[16,16,0],[44,16,0],[16,44,2],[44,44,2],[16,68,2],[44,68,2]],
  [[12,12,0],[30,23,0],[48,34,0],[16,46,2],[39,51,2],[16,68,2],[39,73,2]],
  [13,32,52,71].flatMap(y => [[18,y,1],[42,y,1]]),
  [17,42,67].flatMap((y,j) => [12,30,48].map(x => [x,y,[2,1,0][j]])),
]
function Dot({ color, x, y, r }: { color: string; x: number; y: number; r: number }) {
  return <g transform={`translate(${x} ${y}) scale(${r / 10})`} fill={color}>
    <circle r="10" />
    <circle r="6.8" fill="none" stroke="#fffdf2" strokeWidth="1.45" />
    <circle r="3.1" fill="none" stroke="#fffae6" strokeWidth="1.1"/>
    <circle r="1" fill="#fff9dd" />
  </g>
}
function Tong({ n }: { n: number }) {
  if (n !== 1) return <>{dotPatterns[n - 1].map(([x, y, c], k) =>
    <Dot key={k} x={x} y={y} color={dotColors[c]} r={[0, 14, 11.4, 11.6, 11, 10.8, 9, 8.9, 8.25][n - 1]} />)}</>
  return <g transform="translate(30 42)">
    <circle r="24.25" stroke={green} strokeWidth="4.3" fill="none" />
    <circle r="20" stroke={green} strokeWidth="1.5" fill="none" />
    {Array.from({ length: 10 }, (_, i) => <path key={i} transform={`rotate(${36 * i})`}
      d="M0 -18 Q8 -13 0 -7 Q-8 -13 0 -18Z" fill={i % 2 ? green : blue} />)}
    <Dot x={0} y={0} r={8} color={red}/>
  </g>
}

function Sparrow() {
  return <g strokeLinejoin="round" strokeLinecap="round">
    <path fill={green} d="M26 40 Q7 39 4 22 Q10 28 15 27 L6 14 Q16 20 23 20 Q18 10 20 6 Q34 21 32 31Z"/>
    <path fill={blue} d="M25 40 Q12 37 9 29 Q26 35 29 24 L42 15 L48 18 Q38 27 38 37 Q40 48 31 54 L16 44Z"/>
    <path fill={green} d="M29 30 Q42 22 53 23 L45 30 L57 28 Q51 36 41 37 L52 39 Q43 46 32 42Z"/>
    <path d="M30 30 Q31 19 37 17 Q46 10 48 20 L41 21 L35 35" fill={blue}/>
    <circle cx="42" cy="17.5" r="2" fill="white"/>
    <path d="M41 12 L36 7 42 9 46 6 47 13 M47 17 L56 20 47 22" fill={red}/>
    <path d="M24 43 L6 68 Q15 66 23 57 L13 75 Q24 72 29 57 L28 79 Q39 69 34 51 L47 72 Q50 60 36 45Z" fill={green}/>
    <path d="M25 53 L19 65 M30 58 L30 70 M36 53 L42 62" fill="none" stroke="#ffdf83" strokeWidth="2.8"/>
    <path d="M13 48 Q28 43 48 50 M23 39 L22 47 M33 41 L34 48" fill="none" stroke={red} strokeWidth="3.5"/>
    <path d="M16 38 Q27 42 38 35" fill="none" stroke="#fffbea" strokeWidth="2.3"/>
  </g>
}
function Stick({ x,y,c=0,a=0,h=1 }: { x:number; y:number; c?:number; a?:number; h?:number }) {
  return <g fill={dotColors[c]} transform={`translate(${x} ${y}) rotate(${a}) scale(1 ${h})`}>
    <rect x="-4" y="-13" width="8" height="26" rx="2"/>
    <path d="M-1 -9 L-1 9" stroke="#fffbdf" strokeWidth="1.5" opacity=".8"/>
    {[-11, 0, 11].map(i => <rect key={i} x="-5.7" y={i - 2.1} width="11.4" height="4.2" rx="1.9"/>)}
  </g>
}
function Bamboo({ n }: { n: number }) {
  if (n === 1) return <Sparrow />
  if (n === 2) return <><Stick x={30} y={23} c={1} h={1.18}/><Stick x={30} y={61} h={1.18}/></>
  if (n === 3) return <><Stick x={30} y={22} c={1} h={1.18}/><Stick x={16} y={61} h={1.18}/><Stick x={44} y={61} h={1.18}/></>
  if (n === 4 || n === 5) return <>{[16,44].flatMap((x,i) => [22,62].map((y,j) => <Stick key={x+y} x={x} y={y} h={1.13} c={i===j ? 1 : 0}/>))}
    {n === 5 && <Stick x={30} y={42} c={2} a={-6}/>}</>
  if (n === 6) return <>{[13,30,47].flatMap(x => [23,61].map((y,i) => <Stick key={x+y} x={x} y={y} h={1.17} c={1-i}/>))}</>
  if (n === 7 || n === 9) return <>{[13,30,47].flatMap((x,i) => [17,42,67].map((y,j) => n === 7 && j === 0 && i !== 1 ? null :
    <Stick key={x+y} x={x} y={y} h={.79} c={n===7 ? [2,0,1][j] : [1,2,0][i]} />))}</>
  return <>{[14,46].flatMap(x => [24,60].flatMap((y,j) => [-1,1].map(k => <Stick key={`${x}-${y}-${k}`} x={x + 6*k} y={y} h={1.04} c={x===14 ? 1:0} a={k*(j===1 ? 19 : -19)} />)))}</>
}

export const TileLibrary = memo(function TileLibrary() {
  return <svg width="0" height="0" style={{position:'absolute'}} aria-hidden="true"><defs>
    {Array.from({length:27}, (_,i) => <symbol key={i} id={`tile-${i}`} viewBox="0 0 60 84">
      {i < 9 ? <Wan n={i+1}/> : i < 18 ? <Tong n={i-8}/> : <Bamboo n={i-17}/>}
    </symbol>)}
  </defs></svg>
})

export const Piece = memo(function Piece({ tile, className = '', miniNumber = false }: {
  tile: Tile; className?: string; miniNumber?: boolean
}) {
  return <span className={`piece ${className}`} aria-label={tileName(tile)} role="img">
    <svg aria-hidden="true" viewBox="0 0 60 84"><use href={`#tile-${face(tile)}`}/></svg>
    {miniNumber && <small>{face(tile)%9+1}</small>}
  </span>
})
