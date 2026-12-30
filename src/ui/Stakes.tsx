import {maxCap,maxRounds,whole} from '../game/stakes'
import {Row,Segmented} from './Controls'
import './stakes.css'

type Field={value:number;set:(n:number)=>void;max:number}
export function NumberBox({name,unit='豆',value,set,min=1,max}:{name:string;unit?:string;min?:number}&Field){
  return <label className="number-box"><input aria-label={name} type="number" inputMode="numeric" min={min} max={max} step={1}
    value={value||''} placeholder="手填" aria-invalid={!whole(value,min,max)} onChange={e=>set(e.target.valueAsNumber||0)}/><span>{unit}</span></label>
}
export function BaseRow({value,set,max}:Field){
  return <Row label="底豆"><div className="stake-edit">
    <Segmented options={[[1,'1'],[5,'5'],[10,'10'],[20,'20']]} value={value} set={set}/>
    <NumberBox name="底豆" value={value} set={set} max={max}/>
  </div></Row>
}
export function CapRow({value,set}:Omit<Field,'max'>){
  return <Row label="封顶"><div className="stake-edit">
    <Segmented options={[[3,'3 番'],[4,'4 番'],[5,'5 番'],[6,'6 番']]} value={value} set={set}/>
    <NumberBox name="封顶番数" value={value} set={set} max={maxCap} unit="番"/>
  </div></Row>
}
export function RoundRow({value,set}:Omit<Field,'max'>){
  return <Row label="连续局数"><div className="stake-edit">
    <Segmented options={[[1,'1 局'],[4,'4 局'],[8,'8 局'],[16,'16 局']]} value={value} set={set}/>
    <NumberBox name="连续局数" value={value} set={set} max={maxRounds} unit="局"/>
  </div></Row>
}
