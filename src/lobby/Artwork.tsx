import {Piece} from '../art/Tiles'
import {Cover} from '../art/Landscape'
import {useImages} from '../art/Images'
import type {Game} from './session'

export function HeroArt({kind,custom}:{kind:Game;custom?:string|null}){
  const images=useImages().images
  const source=custom===undefined?images[kind]:custom
  const mahjong=kind==='mahjong',three=kind==='three'
  return <div className={'illustration '+kind} aria-hidden="true">
    {source?<img className="cover-image" alt="" src={source}/>:<>
      <Cover kind={kind}/>
      <div className="hero-stage">
        <div className="hero-shadow"/>
        <div className="hero-fan">{mahjong?[72,0,36].map(t=><Piece tile={t} key={t}/>):ALL_GAMES&&
          (three?['Q','K','A']:['A','A']).map((v,i)=><span key={i} className={`hero-card ${!three&&i===0?'black':''}`}>
            <b>{v}</b><i>{three?'♥':i===0?'♠':'♦'}</i><strong>{three?'♥':i===0?'♠':'♦'}</strong>
          </span>)}</div>
      </div>
    </>}
  </div>
}
