import {useId,useLayoutEffect,useRef,useState,type KeyboardEvent,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Check,ChevronDown,ListFilter,Search,X,type LucideIcon} from 'lucide-react'
import './picker.css'

type Choice<T>={value:T;label:string;detail?:string;icon?:string;disabled?:boolean;art?:ReactNode}
interface Props<T extends string|number>{
  label:string;value:T;options:Choice<T>[];set:(value:T)=>void
  hint?:string;icon?:LucideIcon;placeholder?:string;display?:string;columns?:1|2
}

// An Android back press must dismiss only the frontmost choice, including
// when it is opened from inside the provider editor or the history dialog.
export function closePicker(){
  const button=document.querySelector<HTMLButtonElement>('dialog.choice-sheet[open] .choice-close')
  button?.click()
  return !!button
}

export function Picker<T extends string|number>(props:Props<T>){
  const {label,value,options,placeholder,display}=props
  const [open,toggle]=useState(false)
  const id=useId(),button=useRef<HTMLButtonElement>(null)
  const selected=options.find(o=>o.value===value)
  const text=display??selected?.label??placeholder??'请选择'
  return <>
    <button type="button" ref={button} value={value} className="choice-trigger" aria-label={label} aria-describedby={id+'-text'}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open?id:undefined} title={text}
      onClick={()=>toggle(true)} onKeyDown={event=>{
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();toggle(true)}
      }}>
      <span id={id+'-text'}>{text}</span><ChevronDown size={16}/>
    </button>
    {open&&createPortal(<ChoiceSheet {...props} id={id} close={()=>{
      toggle(false);button.current?.focus({preventScroll:true})
    }}/>,document.body)}
  </>
}

function ChoiceSheet<T extends string|number>({label,hint,value,options,set,icon:Icon=ListFilter,id,close,columns=1}:Props<T>&{id:string;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null),list=useRef<HTMLDivElement>(null)
  const [query,search]=useState('')
  const term=query.toLowerCase().trim()
  const choices=term?options.filter(o=>`${o.label} ${o.detail??''}`.toLowerCase().includes(term)):options
  const selected=choices.find(o=>o.value===value&&!o.disabled)??choices.find(o=>!o.disabled)
  const filter=options.length>8
  useLayoutEffect(()=>{
    const sheet=dialog.current!
    sheet.showModal()
    const first=list.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')
    first?.focus({preventScroll:true});first?.scrollIntoView({block:'nearest'})
    return ()=>sheet.close()
  },[])
  const dismiss=()=>{dialog.current?.close();close()}
  function key(event:KeyboardEvent<HTMLDialogElement>){
    const {key,target}=event
    if(event.nativeEvent.isComposing)return
    if(key==='Escape'){event.preventDefault();event.stopPropagation();dismiss();return}
    const editing=target instanceof HTMLInputElement
    if(editing&&key==='Enter'){
      event.preventDefault();list.current?.querySelector<HTMLButtonElement>('button:enabled')?.click();return
    }
    if(editing&&key!=='ArrowDown'&&key!=='ArrowUp')return
    const step=key==='ArrowDown'?columns:key==='ArrowUp'?-columns:key==='ArrowRight'?1:key==='ArrowLeft'?-1:0
    if(!step&&key!=='Home'&&key!=='End')return
    event.preventDefault()
    const buttons=Array.from(list.current!.querySelectorAll<HTMLButtonElement>('button:enabled'))
    if(!buttons.length)return
    const current=buttons.indexOf(target as HTMLButtonElement)
    const next=key==='Home'?0:key==='End'?buttons.length-1:current<0?(step>0?0:buttons.length-1):Math.max(0,Math.min(buttons.length-1,current+step))
    const focusable=list.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')
    if(focusable)focusable.tabIndex=-1
    buttons[next].tabIndex=0
    buttons[next].focus({preventScroll:true});buttons[next].scrollIntoView({block:'nearest'})
  }
  return <dialog id={id} aria-label={label} className="choice-sheet" ref={dialog} onKeyDown={key}
    onCancel={e=>{e.preventDefault();e.stopPropagation();dismiss()}}
    onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget)dismiss()}}>
    <div className="choice-card">
      <div className="choice-heading">
        <i><Icon size={21}/></i><div><h2>{label}</h2>{hint&&<p>{hint}</p>}</div>
        <button type="button" className="choice-close" aria-label="关闭选项" onClick={dismiss}><X size={19}/></button>
      </div>
      {filter&&<div className="choice-search"><Search size={16}/><input type="search" autoComplete="off" spellCheck={false}
        placeholder={`搜索${label}`} aria-label={`搜索${label}`} value={query} onChange={e=>{search(e.target.value);list.current!.scrollTop=0}}/></div>}
      <div ref={list} role="listbox" aria-label={label} className={'choice-list'+(columns===2?' paired':'')}>
        {choices.map(o=><button key={o.value} type="button" role="option" value={o.value} aria-selected={o.value===value}
          disabled={o.disabled} tabIndex={o===selected?0:-1} onClick={()=>{set(o.value);dismiss()}}>
          {o.icon&&<img src={o.icon} alt=""/>}
          <span className="choice-name">{o.label}</span>{o.art}
          {o.detail&&<small>{o.detail}</small>}
          <i aria-hidden="true">{o.value===value&&<Check size={14} strokeWidth={3}/>}</i>
        </button>)}
      </div>
      {!choices.length&&<p role="status" className="choice-empty">没有匹配项，请换个关键词</p>}
    </div>
  </dialog>
}
