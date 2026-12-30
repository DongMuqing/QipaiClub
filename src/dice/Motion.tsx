import {useEffect,useState} from 'react'
import {Smartphone,Vibrate,VibrateOff} from 'lucide-react'
import {android,nativeRequest} from '../ai/providers'
import {read,save} from '../store'
import {validCount} from './roll'

interface Settings{count:number;hidden:boolean;vibrate:boolean;shake:boolean}
const defaults:Settings={count:5,hidden:false,vibrate:true,shake:true}
function preferences(){
  const data=read<Settings>('dice',()=>defaults)
  return {...defaults,...data,count:validCount(data?.count)?data.count:5}
}
const vibrate=(phase:string)=>{if(android)void nativeRequest('diceFeedback',{phase}).catch(()=>{})}

export function useDiceMotion(roll:()=>void,cover:()=>void,active:boolean){
  const [settings,change]=useState(preferences)
  const [devices,setDevices]=useState({motion:android,vibrator:android})
  const [progress,show]=useState(0)
  const {shake,vibrate:enabled}=settings
  const listening=active&&shake&&android
  const motion=shake&&devices.motion,motor=enabled&&devices.vibrator
  useEffect(()=>{save('dice',settings)},[settings])
  useEffect(()=>{
    if(!android)return
    let removed=false
    show(0)
    void nativeRequest('diceMotion',{enabled:listening}).then(s=>{if(!removed)setDevices(JSON.parse(s))}).catch(()=>{if(!removed)setDevices({motion:false,vibrator:false})})
    return ()=>{removed=true}
  },[listening])
  useEffect(()=>()=>{if(android)void nativeRequest('diceMotion',{enabled:false}).catch(()=>{})},[])
  useEffect(()=>{
    const pause=()=>{show(0);cover()}
    const hide=()=>{if(document.hidden)pause()}
    const allowed=()=>listening&&!document.hidden&&!document.querySelector('dialog[open]:not(.dice-room)')&&document.activeElement?.tagName!=='INPUT'
    window.onDicePause=pause
    window.onDiceProgress=ms=>show(allowed()?ms:0)
    window.onDiceShake=()=>{show(0);if(allowed())roll()}
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      delete window.onDiceShake;delete window.onDiceProgress;delete window.onDicePause
      document.removeEventListener('visibilitychange',hide)
    }
  })
  function feedback(phase:'roll'|'settle'|'reveal'){
    if(phase==='roll'){
      show(0)
      if(motor||listening)vibrate(motor?phase:'silentRoll')
    }else if(motor)vibrate(phase)
  }
  const vibrationButton=(disabled:boolean)=><button className="dice-icon" aria-label="振动反馈" aria-pressed={motor} disabled={!devices.vibrator||disabled} onClick={()=>{
    change({...settings,vibrate:!enabled});vibrate(enabled?'stop':'reveal')
  }}>{motor?<Vibrate/>:<VibrateOff/>}</button>
  const motionButton=(disabled:boolean)=><button disabled={!devices.motion||disabled} aria-pressed={motion} aria-label="摇动手机" onClick={()=>change({...settings,shake:!shake})}>
    <Smartphone size={15}/>{devices.motion?'摇动手机':'仅支持点击'}<i/></button>
  return {settings,change,devices,feedback,motion,progress:motion&&active?progress:0,motionButton,vibrationButton}
}
