import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
export const version=JSON.parse(readFileSync('package.json','utf8')).version
export const releaseDir=resolve('release','v'+version)
const name='棋牌小馆'
export const prefix=`QipaiClub-v${version}`
export const editions=[{
  key:'full',full:true,name,label:name,title:name,archiveName:prefix+'-bundle',
  androidId:'cn.chuanma.club',icon:'src/art/full.svg',out:join(releaseDir,name),
  html:resolve('dist','full','index.html')
}]
