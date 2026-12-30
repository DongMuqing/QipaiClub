import {useEffect,useRef,useState} from 'react'
import {Camera,CameraOff,Image,LoaderCircle,ScanLine} from 'lucide-react'
import jsQR from 'jsqr'
import {readPhoto} from '../art/photo'
import {Modal} from '../ui/Controls'
import {parseInvite} from './transport'

type Found=(address:string,code:string)=>void
// Only accept the same private IPv4, port and six-digit code as a typed invite.
// Decoded text is never opened as a general URL or sent to a web service.
function readInvite(text:string,found:Found){
  if(!/^http:\/\/[\d.]+:\d{5}\/#\d{6}$/.test(text))return false
  let invitation
  try{invitation=parseInvite(text,'')}catch{return false}
  found(invitation.address,invitation.code)
  return true
}

function decoder(){
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  return (src:CanvasImageSource,w:number,h:number,live:boolean)=>{
    // Match the square preview. Keep a whole screenshot for gallery imports.
    const sw=live?Math.min(w,h):w,sh=live?Math.min(w,h):h
    const scale=Math.min(1,(live?600:1800)/Math.max(sw,sh))
    const width=Math.max(1,Math.round(sw*scale)),height=Math.max(1,Math.round(sh*scale))
    if(width!==canvas.width||height!==canvas.height){canvas.width=width;canvas.height=height}
    ctx.fillStyle='white';ctx.fillRect(0,0,width,height)
    ctx.drawImage(src,(w-sw)/2,(h-sh)/2,sw,sh,0,0,width,height)
    return jsQR(ctx.getImageData(0,0,width,height).data,width,height,{inversionAttempts:live?'dontInvert':'attemptBoth'})?.data
  }
}

function CameraView({close,photo,found}:{close:()=>void;photo:()=>void;found:Found}){
  const ref=useRef<HTMLVideoElement>(null)
  const [error,warn]=useState(''),[hint,instruct]=useState(''),[ready,show]=useState(false)
  const [attempt,retry]=useState(0)
  const latest=useRef(found);latest.current=found
  useEffect(()=>{
    const video=ref.current!,decode=decoder()
    let stream:MediaStream|undefined,ended=false,timer=0,limit=0
    const stop=()=>{
      ended=true;window.clearTimeout(timer);window.clearTimeout(limit)
      stream?.getTracks().forEach(t=>t.stop());video.srcObject=null
    }
    const fail=(message:string)=>{if(!ended){stop();show(false);warn(message)}}
    const visibility=()=>{if(document.hidden&&stream)fail('相机已暂停，返回后可以重新开启。')}
    const capture=()=>{
      if(ended)return
      if(video.readyState>=2&&video.videoWidth&&video.videoHeight){
        window.clearTimeout(limit);show(true)
        try{
          const text=decode(video,video.videoWidth,video.videoHeight,true)
          if(text){
            if(readInvite(text,(address,code)=>{stop();latest.current(address,code)}))return
            instruct('请扫描房主「创建房间」页面的二维码')
          }
        }catch{fail('读取画面失败，请重试或选择房间截图。');return}
      }
      timer=window.setTimeout(capture,200)
    }
    async function start(){
      warn('');instruct('');show(false)
      if(!navigator.mediaDevices?.getUserMedia){fail('此设备不支持相机预览，请更新系统 WebView 或选择房间截图。');return}
      try{
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})
        if(ended){stop();return}
        video.srcObject=stream
        limit=window.setTimeout(()=>fail('相机未能显示画面，请重试或选择房间截图。'),12000)
        await video.play();capture()
      }catch(e){
        fail((e as Error).name==='NotAllowedError'?'相机权限未开启。可在系统设置中允许使用相机，或选择房间截图。':'相机不可用，请关闭其他相机应用后重试，或选择房间截图。')
      }
    }
    document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',stop)
    void start()
    return ()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',stop);stop()}
  },[attempt])
  return <Modal className="scan-dialog narrow" title="扫码入房" icon={ScanLine} close={close}>
    <div className="scan-preview">
      <video ref={ref} playsInline muted autoPlay aria-label="扫码预览"/>
      {ready?<div className="scan-target"><i/></div>:error?<CameraOff size={35}/>:<LoaderCircle className="spin" size={32}/>}
    </div>
    <div className="scan-options">
      <b role="status">{error||hint||(ready?'将房间二维码放入框内':'正在开启相机…')}</b>
      <p>与房主连接同一 Wi-Fi。识别成功后自动入座，画面仅在本机处理。</p>
      {error&&<button className="btn gold" onClick={()=>retry(x=>x+1)}><Camera/>重新开启相机</button>}
      <button className="btn" onClick={photo}><Image/>选择房间截图</button>
    </div>
  </Modal>
}

export function Scanner({found,busy}:{found:Found;busy:boolean}){
  const [live,open]=useState(false),[reading,loading]=useState(false),[error,warn]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const disabled=busy||reading
  const choose=()=>{open(false);warn('');input.current?.click()}
  const accept:Found=(address,code)=>{open(false);warn('');found(address,code)}
  async function photo(file:File){
    warn('');loading(true)
    try{
      const {img}=await readPhoto(file)
      if(!input.current)return
      const text=decoder()(img,img.naturalWidth,img.naturalHeight,false)
      if(!text)warn('未识别到二维码，请选择清晰、完整的房间截图。')
      else if(!readInvite(text,accept))warn('这张二维码无法入房，请选择房主分享的房间二维码。')
    }catch(e){warn((e as Error).message||'无法读取图片，请重试。')}
    finally{loading(false)}
  }
  return <div className="scan-entry">
    <div><button type="button" disabled={disabled} className="btn scan-now" onClick={()=>{warn('');open(true)}}><ScanLine/>扫码入房</button>
      <button type="button" disabled={disabled} className="btn" onClick={choose}><Image/>{reading?'识别中…':'识别截图'}</button></div>
    <input hidden type="file" accept="image/png,image/jpeg,image/webp" ref={input} onChange={e=>{
      const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void photo(file)
    }}/>
    {error&&<p className="lan-error" role="alert">{error}</p>}
    {live&&<CameraView close={()=>open(false)} photo={choose} found={accept}/>}
  </div>
}
