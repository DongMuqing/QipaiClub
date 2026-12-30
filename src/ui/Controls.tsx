import { useEffect, useRef, type ReactNode } from 'react'
import { X, type LucideIcon } from 'lucide-react'

export type Panel = 'score' | 'history' | 'providers' | 'settings' | 'art' | 'help' | 'new' | 'result' | 'wallet' | 'three' | 'texas' | 'leave' | 'dice' | null
export function Modal({ title, icon: Icon, children, close, footer, className = '' }: {
  title: string; icon: LucideIcon; children: ReactNode; close: () => void; footer?: ReactNode; className?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog className={`modal ${className}`} ref={dialog} aria-label={title}
    onCancel={e => { e.preventDefault(); close() }} onClick={e => {if (e.target === e.currentTarget) close()}}>
    <div className="modal-inside">
      <div className="modal-top"><h2><Icon size={22}/>{title}</h2>
        <button type="button" className="icon-btn" aria-label="关闭" onClick={close}><X size={21}/></button>
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-footer">{footer}</div>}
    </div>
  </dialog>
}

export function Toggle({checked, set, label, disabled = false}: {checked:boolean; set:(v:boolean)=>void; label:string; disabled?:boolean}) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
    className="switch" onClick={() => set(!checked)}><span/></button>
}

export function Row({ label, sub, children }: {label:string; sub?:string; children:ReactNode}) {
  return <div className="setting-row"><div><strong>{label}</strong>{sub && <small>{sub}</small>}</div>{children}</div>
}

export function Segmented<T extends number | string>({ options, value, set }: {options:[T,string][];value:T;set:(n:T)=>void}) {
  return <div className="segments">{options.map(([v,label]) => <button key={v} aria-pressed={v===value} onClick={() => set(v)}>{label}</button>)}</div>
}

export function Coin() { return <svg className="bean" aria-hidden="true" viewBox="0 0 32 32" fill="none">
  <path d="M4 13C7 4 19 2 25 7C33 13 28 24 20 27C8 32 0 24 4 13Z" fill="#d88518" stroke="#9d5815" strokeWidth="1.8"/>
  <path d="M4.5 12C7 4 18 1 25 6C32 12 24 23 15 24.5C6 27 1 20 4.5 12Z" fill="#ffc940" stroke="#a86812" strokeWidth="1.45"/>
  <path d="M7 15Q9 6 19 6" stroke="#fff2a8" strokeWidth="3.2" strokeLinecap="round"/>
  <path d="M10.5 21C19 19 11.5 11.5 23 9" stroke="#ae6815" strokeWidth="2.6" strokeLinecap="round"/>
  <path d="M15 21C20 19 16.5 13.5 23 12" stroke="#ffe881" strokeWidth="1.8" strokeLinecap="round"/>
</svg> }
export const sign = (value: number) => value > 0 ? `+${value}` : `${value}`
export function Change({value}: {value:number}) { return <span className={`change ${value > 0 ? 'positive' : value < 0 ? 'negative':''}`}>{sign(value)}</span> }
