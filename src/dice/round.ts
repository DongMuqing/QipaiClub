import {rollDice,tally} from './roll'

export const maxDicePlayers=9
type Stats=ReturnType<typeof tally>
export interface DiceView {
  players:{seat:number;rolled:boolean;stats?:Stats}[]
  mine?:number[]
  result?:Stats & {openedBy:number}
}

// The host samples each occupied seat exactly once. Unclaimed cups are
// included even if a player opens early or someone goes offline.
export class DiceRound {
  private cups:Map<number,{values:number[];rolled:boolean}>
  private opener:number|null=null
  constructor(seats:number[],count:number){
    this.cups=new Map(seats.map(seat=>[seat,{values:rollDice(count),rolled:false}]))
  }
  get opened(){return this.opener!==null}
  roll(seat:number){
    const cup=this.cups.get(seat)
    if(!cup||cup.rolled||this.opened)return false
    cup.rolled=true
    return true
  }
  open(seat:number){
    if(this.opened||!this.cups.has(seat))return false
    this.opener=seat
    return true
  }
  view(seat:number):DiceView{
    const entries=[...this.cups],own=this.cups.get(seat)
    if(this.opener===null){
      const view:DiceView={players:entries.map(([seat,{rolled}])=>({seat,rolled}))}
      if(own?.rolled)view.mine=[...own.values]
      return view
    }
    return {
      players:entries.map(([seat,{rolled,values}])=>({seat,rolled,stats:tally(values)})),
      result:{openedBy:this.opener,...tally(entries.flatMap(([,cup])=>cup.values))}
    }
  }
}
