export const minDice=1,maxDice=99
export const validCount=(n:number)=>Number.isInteger(n)&&n>=minDice&&n<=maxDice
export function rollDice(n:number,random=(pool:Uint8Array)=>crypto.getRandomValues(pool)){
  if(!validCount(n))throw new RangeError(`请选择 ${minDice}～${maxDice} 颗骰子`)
  const values:number[]=[],bytes=new Uint8Array(32)
  // Only 0…251 is evenly divisible into six outcomes.
  while(values.length<n){
    random(bytes)
    for(const byte of bytes)if(byte<252){
      values.push(byte%6+1)
      if(values.length===n)break
    }
  }
  return values
}
export function tally(values:readonly number[]){
  const counts=[0,0,0,0,0,0]
  let total=0
  for(const value of values){
    if(!Number.isInteger(value)||value<1||value>6)throw new RangeError('无效点数')
    counts[value-1]++;total+=value
  }
  return {counts,total}
}
export const spots=[[4],[2,6],[2,4,6],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]]
export const faces=[1,2,3,4,5,6]
