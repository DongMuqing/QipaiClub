import {useEffect,useRef,useState} from 'react'
import {RotateCw,Smartphone} from 'lucide-react'
import {nativeRequest} from '../ai/providers'

const portrait=()=>matchMedia('(orientation: portrait)').matches
export function Orientation({notify}:{notify:(text:string)=>void}){
  const [upright,set]=useState(portrait)
  const changed=useRef(false),timer=useRef(0)
  useEffect(()=>{
    const query=matchMedia('(orientation: portrait)')
    const resize=()=>set(query.matches)
    query.addEventListener('change',resize)
    return ()=>{
      query.removeEventListener('change',resize);window.clearTimeout(timer.current)
      if(changed.current)void nativeRequest('orientation',{mode:'system'}).catch(()=>{})
    }
  },[])
  async function switchScreen(){
    window.clearTimeout(timer.current);changed.current=true
    try{
      await nativeRequest('orientation',{mode:upright?'landscape':'portrait'})
      timer.current=window.setTimeout(()=>{
        if(portrait()===upright)notify('系统未切换方向，请退出分屏或旋转设备后重试')
      },2200)
    }catch{notify('当前窗口不支持切换方向')}
  }
  const label=upright?'横屏':'竖屏'
  return <button type="button" className="orient-btn" aria-label={label} onClick={switchScreen}>
    {upright?<RotateCw aria-hidden="true"/>:<Smartphone aria-hidden="true"/>}<span>{label}</span>
  </button>
}
