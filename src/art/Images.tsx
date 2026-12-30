import {createContext, useContext, useEffect, useState, type ReactNode} from 'react'

export type ArtKey = `face-${number}` | 'mahjong' | 'three' | 'texas' | 'background'
export type Pictures = Partial<Record<ArtKey,string>>
type Library = {images:Pictures; save:(draft:Pictures)=>Promise<void>; loaded:boolean}
const LibraryContext=createContext<Library>({images:{},save:async()=>{},loaded:false})
export const useImages=()=>useContext(LibraryContext)

// Keep the (potentially large) picture data out of the save-game quota. Each
// edition has its own single, atomic record. File URLs can lack IndexedDB.
const key=ALL_GAMES?'club':'mahjong'
const localKey=`cm.art.v3.${key}`
function database(draft?:Pictures):Promise<Pictures>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('chuanma-art',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('themes')
    req.onerror=req.onblocked=()=>reject(new Error('无法访问图片库'))
    req.onsuccess=()=>{
      const db=req.result
      try{
        const tx=db.transaction('themes',draft?'readwrite':'readonly'),store=tx.objectStore('themes')
        const result=draft?store.put(draft,key):store.get(key)
        tx.oncomplete=()=>{db.close();resolve(draft||result.result||{})}
        tx.onabort=()=>{db.close();reject(tx.error)}
      }catch(e){db.close();reject(e)}
    }
  })
}
const allowed=(k:string)=>/^(face-[0-8]|background|mahjong)$/.test(k)||ALL_GAMES&&/^(three|texas)$/.test(k)
function clean(raw:Pictures):Pictures{
  return Object.fromEntries(Object.entries(raw||{}).filter(([k,v])=>allowed(k)&&typeof v==='string'&&/^data:image\/(webp|jpeg|png);base64,/.test(v)))
}
export function ArtProvider({children}:{children:ReactNode}){
  const [images,replace]=useState<Pictures>({})
  const [storage,choose]=useState<'database'|'local'|null>(null)
  useEffect(()=>{
    let alive=true
    const load=async()=>{
      try{
        const fallback=localStorage.getItem(localKey)
        if(fallback){replace(clean(JSON.parse(fallback)));choose('local');return}
      }catch{/* Private storage can be unavailable. */}
      try{
        const initial=await database()
        if(alive){replace(clean(initial));choose('database')}
      }catch{if(alive)choose('local')}
    }
    void load();return ()=>{alive=false}
  },[])
  async function save(draft:Pictures){
    const data=clean(draft)
    if(storage==='database')await database(data)
    else if(storage==='local'){
      // Reserve space for local match history when sharing localStorage.
      const encoded=JSON.stringify(data)
      if(encoded.length>2800000)throw new Error('图片太多')
      if(Object.keys(data).length)localStorage.setItem(localKey,encoded)
      else localStorage.removeItem(localKey)
    }else throw new Error('图片库还未就绪')
    replace(data)
  }
  return <LibraryContext.Provider value={{images,save,loaded:!!storage}}>{children}</LibraryContext.Provider>
}
