import {Resvg} from '@resvg/resvg-js'
import {mkdirSync,readFileSync,writeFileSync,existsSync,copyFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {editions,releaseDir} from './editions.mjs'

if(process.platform!=='win32') throw new Error('请在 Windows x64 中构建桌面版')
const run=(command,args)=>execFileSync(command,args,{windowsHide:true,stdio:'inherit'})
const cache=resolve('.cache')
const deps=join(cache,'WebView2')
const compiler=join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe')
for(const path of [cache,deps,releaseDir])mkdirSync(path,{recursive:true})

const version='1.0.4402.50'
const hash='ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b'
const pkg=join(cache,'webview2.zip')
const valid=()=>existsSync(pkg)&&createHash('sha256').update(readFileSync(pkg)).digest('hex')===hash
if(!valid())run('curl.exe',['-fL','--retry','3',`https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/${version}/microsoft.web.webview2.${version}.nupkg`,'-o',pkg])
if(!valid())throw new Error('WebView2 SDK 文件校验失败')
const core='lib/net462/Microsoft.Web.WebView2.Core.dll'
const forms='lib/net462/Microsoft.Web.WebView2.WinForms.dll'
const loader='runtimes/win-x64/native/WebView2Loader.dll'
run('tar.exe',['-xf',pkg,'-C',deps,core,forms,loader,'LICENSE.txt','NOTICE.txt'])
for(const {key,name,icon:sourceIcon,out:release,html,full} of editions){
mkdirSync(release,{recursive:true})
const svg=readFileSync(sourceIcon,'utf8')
const sizes=[16,24,32,48,64,128,256]
const pngs=sizes.map(width=>new Resvg(svg,{fitTo:{mode:'width',value:width}}).render().asPng())
const header=Buffer.alloc(6+sizes.length*16)
header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4)
let offset=header.length
pngs.forEach((png,i)=>{
  const pos=6+i*16
  header[pos]=header[pos+1]=sizes[i]%256
  header.writeUInt16LE(1,pos+4);header.writeUInt16LE(32,pos+6)
  header.writeUInt32LE(png.length,pos+8);header.writeUInt32LE(offset,pos+12)
  offset+=png.length
})
const icon=join(cache,key+'.ico')
writeFileSync(icon,Buffer.concat([header,...pngs]))
const target=join(release,name+'.exe')
const notices=['react','react-dom','scheduler','lucide-react','jsqr'].map(k=>k+'\n'+readFileSync(`node_modules/${k}/LICENSE`,'utf8'))
notices.push('@lobehub/icons-static-svg\n'+readFileSync('src/art/icons-LICENSE.txt','utf8'))
notices.push('Magpie · 供应商接口参考及部分服务图标\n'+readFileSync('src/art/magpie-LICENSE.txt','utf8'))
notices.push('qrcode-generator\n'+readFileSync('src/art/qr-LICENSE.txt','utf8'))
notices.push('WebView2\n'+readFileSync(join(deps,'LICENSE.txt'),'utf8'),readFileSync(join(deps,'NOTICE.txt'),'utf8'))
writeFileSync(join(release,'第三方许可.txt'),'\ufeff'+notices.join('\n\n------------\n\n'))
run(compiler,['/nologo','/utf8output','/codepage:65001','/target:winexe','/optimize+','/platform:x64','/out:'+target,'/win32icon:'+icon, ...(full?['/define:ALL_GAMES']:[]),
  '/win32manifest:'+resolve('desktop/desktop.manifest'),'/reference:System.Core.dll','/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll',
  '/reference:System.Net.Http.dll','/reference:System.Web.Extensions.dll','/reference:System.Security.dll',
  '/reference:'+join(deps,core),'/reference:'+join(deps,forms),
  `/resource:${join(deps,core)},Microsoft.Web.WebView2.Core.dll`, `/resource:${join(deps,forms)},Microsoft.Web.WebView2.WinForms.dll`,
  `/resource:${join(deps,loader)},WebView2Loader.dll`,`/resource:${html},Game.html`,`/resource:${join(release,'第三方许可.txt')},ThirdParty.txt`,
  resolve('desktop/Program.cs'),resolve('desktop/GameWindow.cs'),resolve('desktop/LanHost.cs'),resolve('desktop/LanDiagnostics.cs')])
copyFileSync(html,join(release,name+'.html'))
copyFileSync('scripts/lan.mjs',join(release,'lan.mjs'))
copyFileSync('scripts/server.mjs',join(release,'server.mjs'))
writeFileSync(join(release,'启动本地网页版.cmd'),`@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\nnode server.mjs --portable --open\r\nif errorlevel 1 pause\r\n`)
console.log(`已打包 ${target}`)
}
