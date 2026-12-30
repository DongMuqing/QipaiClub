import {canShowDice,frontFace,layout} from '../src/dice/Scene'
import {faces,maxDice,rollDice,spots,tally,validCount} from '../src/dice/roll'

function check(condition:boolean,description:string){if(!condition)throw new Error(description)}
function invalid(action:()=>unknown){
  try{action()}catch(e){if(e instanceof RangeError)return;throw e}
  throw new Error('Expected RangeError')
}
check(maxDice===99&&validCount(21)&&validCount(99),'dice count limit')
for(const n of [-1,0,1.5,100,Infinity,NaN]){
  check(!validCount(n),'invalid count');invalid(()=>rollDice(n))
}
for(const n of [-1,0,1.5,7,NaN])invalid(()=>tally([n]))
for(const n of faces){
  check(frontFace(n)===n,'wrong die orientation')
  check(new Set(spots[n-1]).size===n,'wrong pip count')
}
// Force one empty batch, then verify the mapping for all 252 accepted bytes.
let batches=0
const all=Array.from({length:14},(_,i)=>rollDice(18,bytes=>{
  if(batches++===0)return bytes.fill(255)
  bytes.set([252,253,254,255])
  for(let j=0;j<18;j++)bytes[4+j]=i*18+j
  return bytes
})).flat()
check(batches===15,'discarded batch not retried')
const result=tally(all)
check(result.counts.every(n=>n===42)&&result.total===882,'unequal outcomes')
for(let n=1;n<=maxDice;n++){
  const values=rollDice(n,bytes=>bytes.fill(n)),{counts,total}=tally(values)
  check(values.length===n&&total===n*(n%6+1)&&counts[n%6]===n,'sum or distribution')
  for(const [w,h] of [[246,95],[288,125],[302,187],[333,391],[540,575]]){
    const dice=layout(n,w,h)
    check(dice.length===n,'missing die')
    if(!canShowDice(n,w,h)){check(dice[0].edge<23,'unnecessary compact view');continue}
    dice.forEach(({x,y,edge},i)=>{
      check(edge>=23&&Math.min(x,w-x,y,h-y)>.6*edge,'clipped face')
      for(const die of dice.slice(0,i))check(Math.hypot(x-die.x,y-die.y)>1.25*edge,'overlapping faces')
    })
  }
}
check(!canShowDice(99,330,250)&&canShowDice(99,540,575),'summary breakpoint')
console.log('  ✓ 骰子 1～99 颗、无偏抽样、正面与点数、横竖屏布局和总计')
