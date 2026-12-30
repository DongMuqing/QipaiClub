import assert from 'node:assert/strict'
import {call,wait} from './avd.mjs'

const accel=async value=>{const reply=await call('emu','sensor','set','acceleration',value);assert.match(reply,/OK/)}
export const rest=()=>accel('0:9.78:0.81')
export async function shake(duration=2700){
  const start=performance.now()
  let i=0
  try{
    while(performance.now()-start<duration){
      await accel(i++%2?'18:10:6':'-18:10:-6');await wait(100)
    }
  }finally{await rest()}
}
