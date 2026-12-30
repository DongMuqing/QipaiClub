import {readPhoto as load, type Decoded} from '../art/photo'
import {useRef,useState} from 'react'
import {BadgeCheck, Check, ImagePlus, Palette, RotateCcw, UserRound, X} from 'lucide-react'
import {portraitNames as names} from '../ai/providers'
import {useImages,type ArtKey,type Pictures} from '../art/Images'
import {DefaultPortrait} from '../art/Portraits'
import {ValleyView} from '../art/Landscape'
import {HeroArt} from '../lobby/Artwork'
import {Modal} from './Controls'
import './appearance.css'

const covers:{key:ArtKey;name:string}[]=ALL_GAMES?[
  {key:'background',name:'大厅背景'},{key:'mahjong',name:'四川麻将'},
  {key:'three',name:'炸金花'},{key:'texas',name:'德州扑克'}
]:[{key:'background',name:'大厅背景'},{key:'mahjong',name:'四川麻将'}]
const face=(s:number):ArtKey=>`face-${s}`
const number=(k:ArtKey)=>k.startsWith('face-')?Number(k.slice(5)):-1
const aspect=(k:ArtKey)=>k==='background'?16/9:number(k)>=0?1:1.4
const emptyView={zoom:1,x:50,y:50}
type Position=typeof emptyView
function render(img:HTMLImageElement,k:ArtKey,pos:Position){
  const ratio=aspect(k),w=img.naturalWidth,h=img.naturalHeight
  const sw=Math.min(w,h*ratio)/pos.zoom,sh=sw/ratio
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.min(Math.round(sw),k==='background'?1920:number(k)>=0?384:980))
  canvas.height=Math.max(1,Math.round(canvas.width/ratio))
  const ctx=canvas.getContext('2d')!
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(img,(w-sw)*pos.x/100,(h-sh)*pos.y/100,sw,sh,0,0,canvas.width,canvas.height)
  const data=canvas.toDataURL('image/webp',.91)
  return data.startsWith('data:image/webp')||data.length<500000?data:canvas.toDataURL('image/jpeg',.9)
}
function Preview({id,src}:{id:ArtKey;src?:string}){
  if(src)return <img src={src} alt=""/>
  if(id==='background')return <ValleyView/>
  if(id==='mahjong'||id==='three'||id==='texas')return <HeroArt kind={id} custom={null}/>
  return <DefaultPortrait seat={number(id)}/>
}
export function Appearance({avatar,close,apply}:{avatar:number;close:()=>void;apply:(n:number)=>void}){
  const {images,save,loaded}=useImages()
  const [draft,set]=useState<Pictures>(images)
  const [id,focus]=useState<ArtKey>(face(avatar))
  const [own,choose]=useState(avatar)
  const [busy,lock]=useState(false)
  const [error,warn]=useState('')
  const [source,crop]=useState<Decoded|null>(null)
  const [pos,move]=useState(emptyView)
  const picker=useRef<HTMLInputElement>(null)
  const faceId=number(id)
  const name=faceId>=0?names[faceId]:covers.find(v=>v.key===id)?.name
  const reset=(k:ArtKey)=>{focus(k);warn('')}
  async function changeImage(file:File){
    lock(true);warn('')
    try{const data=await load(file);move(emptyView);crop(data)}
    catch(e){warn((e as Error).message)}finally{lock(false)}
  }
  const useCrop=()=>{
    if(!source)return
    try{set({...draft,[id]:render(source.img,id,pos)});crop(null);warn('')}
    catch{warn('无法裁剪这张图片，请缩小后再试')}
  }
  async function persist(){
    lock(true)
    try{await save(draft);apply(own)}
    catch{warn('无法保存，请检查本机存储权限或尝试较小的图片。当前外观仍保留。')}
    finally{lock(false)}
  }
  const quit=()=>{if(busy)return;if(source){crop(null);warn('')}else close()}
  const ratio=aspect(id)
  const horizontal=!!source&&source.img.naturalWidth/source.img.naturalHeight>ratio
  return <Modal title={source?'裁剪图片 · '+name:'更换外观'} icon={Palette} className="art-dialog" close={quit} footer={source?<>
    <button className="btn" onClick={quit}><X/>取消</button><button className="btn gold" onClick={useCrop}><Check/>使用图片</button>
  </>:<>
    <button className="text-btn push" disabled={busy} onClick={()=>{set({});choose(0);reset('face-0')}}><RotateCcw size={15}/>全部恢复</button>
    <button className="btn" disabled={busy} onClick={close}>取消</button><button className="btn gold" disabled={busy||!loaded} onClick={persist}><Check/>保存外观</button>
  </>}>
    <input ref={picker} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="选择本地图片" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void changeImage(file)}}/>
    {source?<div className="art-crop">
      <div className="crop-view" style={{aspectRatio:String(ratio),width:`min(100%,${ratio*34}dvh)`}}>
        <img src={source.source} alt="裁剪预览" style={{objectPosition:`${pos.x}% ${pos.y}%`,transformOrigin:`${pos.x}% ${pos.y}%`,transform:`scale(${pos.zoom})`}}/>
      </div>
      {([['zoom','缩放'],['x','左右'],['y','上下']] as const).map(([key,label])=>{
        const zoom=key==='zoom',disabled=pos.zoom===1&&(key==='x'&&!horizontal||key==='y'&&horizontal)
        return <label key={key} className={disabled?'faint':''}>{label}<input type="range" disabled={disabled} aria-label={label} value={pos[key]} min={zoom?1:0} max={zoom?4:100} step={zoom?.05:1} onChange={e=>move({...pos,[key]:Number(e.target.value)})}/><small>{Math.round(pos[key]*(zoom?100:1))}%</small></label>
      })}
      <button className="text-btn" onClick={()=>move(emptyView)}><RotateCcw size={14}/>重置位置</button>
    </div>:<div className="art-catalog">
      <h3>人物头像 <small>选中后可设为我的头像，或替换图片</small></h3>
      <div className="art-faces">{names.map((text,n)=><button key={n} aria-pressed={id===face(n)} aria-label={text+'头像'} disabled={busy} onClick={()=>reset(face(n))}>
        <span><Preview id={face(n)} src={draft[face(n)]}/></span>{n===own&&<BadgeCheck className="my-face-badge" size={18}/>}<small>{text}</small></button>)}</div>
      <h3>背景与玩法封面</h3>
      <div className="art-covers">{covers.map(({key,name})=><button key={key} disabled={busy} aria-pressed={id===key} onClick={()=>reset(key)} aria-label={name+'图片'}>
        <span><Preview id={key} src={draft[key]}/></span><small>{name}</small></button>)}</div>
      <div className="art-controls"><div className="art-focus"><b>{name}</b><small>{draft[id]?'已替换':'内置图片'}</small></div>
        {faceId>=0&&<button className="text-btn" disabled={busy||own===faceId} onClick={()=>choose(faceId)}><UserRound size={15}/>{own===faceId?'我的头像':'设为我的头像'}</button>}
        {!!draft[id]&&<button className="text-btn" disabled={busy} onClick={()=>{const next={...draft};delete next[id];set(next);warn('')}}>恢复此图</button>}
        <button className="btn" disabled={busy||!loaded} onClick={()=>picker.current?.click()}><ImagePlus/>{busy?'处理中…':'选择图片'}</button>
      </div>
      <p className="art-note">可选择本机的 JPG、PNG 或 WebP，单张最大 16 MB。保存后只在本机生效，局域网牌友只会收到头像编号。背景图也会淡化显示在牌桌后方。</p>
    </div>}
    {error&&<p className="lan-error" role="alert">{error}</p>}
  </Modal>
}
