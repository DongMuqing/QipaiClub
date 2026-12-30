declare module '*.svg' {
  const src: string
  export default src
}
interface Window {
  chuanmaGuest?:boolean
  chuanmaServer?: boolean
  ChuanmaAndroid?: { postMessage(json:string):void }
  onNativeResult?: (data:{id:number;result:string;error?:string})=>void
  gameBack?: ()=>boolean
  chrome?: {
    webview?: {
      postMessage(data: unknown): void
      addEventListener(type: 'message', cb: (event: MessageEvent) => void): void
    }
  }
}
declare const ALL_GAMES:boolean
declare const APP_VERSION:string
declare function require(path:string):unknown
