import type {Game} from '../lobby/session'

export const maxCap=30
export const maxRounds=999
export const defaultRounds=4
export const whole=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max
export function stakeError(game:Game,base:number,initial:number,cap=3,bigBlind=base*2){
  if(game==='texas'){
    if(!whole(base,1,initial-1))return `小盲请输入 1～${initial-1} 的整数`
    if(!whole(bigBlind,base+1,initial))return `大盲须大于小盲，且不超过 ${initial} 豆，请填写整数`
  }else{
    const max=game==='three'?Math.floor(initial/2):initial
    if(!whole(base,1,max))return `底豆请输入 1～${max} 的整数`
    if(game==='mahjong'&&!whole(cap,1,maxCap))return `封顶请输入 1～${maxCap} 的整数番数`
  }
  return ''
}
export function minimumBalance(game:Game,base:number,initial:number,bigBlind=base*2){
  return game==='texas'?bigBlind:Math.min(initial,base*2)
}
