import {existsSync,readFileSync,writeFileSync,mkdirSync,copyFileSync,cpSync,mkdtempSync,readdirSync} from 'node:fs'
import {join,resolve,delimiter} from 'node:path'
import {homedir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {Resvg} from '@resvg/resvg-js'
import {editions,version} from './editions.mjs'

const win=process.platform==='win32'
const ext=win?'.exe':''
const cache=resolve('.cache/android')
const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||join(cache,'sdk')
const tools=['36.0.0','android-16',...(existsSync(join(sdk,'build-tools'))?readdirSync(join(sdk,'build-tools')).sort().reverse():[])].map(dir=>join(sdk,'build-tools',dir)).find(dir=>existsSync(join(dir,'aapt2'+ext)))
const android=join(sdk,'platforms/android-36/android.jar')
if(!tools||!existsSync(android)) throw new Error('请通过 ANDROID_HOME 指定已安装 Android SDK Platform 36、Build Tools 36 的目录')
const jdk=process.env.JAVA_HOME||''
const cmd=bin=>jdk?join(jdk,'bin',bin+ext):bin+ext
const run=(f,args,opts={})=>execFileSync(f,args,{stdio:'inherit',windowsHide:true,...opts})
const aapt=join(tools,'aapt2'+ext)
const java=cmd('java')
const signer=['-jar',join(tools,'lib/apksigner.jar')]
const [major,minor,patch]=version.split('.').map(Number)
const code=major*10000+minor*100+patch

// The signing identity must survive cache cleanup, but must never be included in a release.
const keyDir=resolve(process.env.CHUANMA_SIGNING_DIR||join(process.env.LOCALAPPDATA||homedir(),'ChuanmaBuild','signing'))
mkdirSync(keyDir,{recursive:true,mode:0o700});mkdirSync(cache,{recursive:true})
const key=join(keyDir,'android.p12')
const passwordFile=join(keyDir,win?'password.dpapi':'password.pass')
const protect=(op,data)=>{
  if(!win)return data
  const ps=`Add-Type -AssemblyName System.Security; $data=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${op}($data,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))`
  return Buffer.from(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{windowsHide:true,input:data.toString('base64'),encoding:'utf8'}),'base64')
}
if(!existsSync(passwordFile)&&!existsSync(key))writeFileSync(passwordFile,protect('Protect',Buffer.from(randomBytes(32).toString('hex'))),{flag:'wx',mode:0o600})
const env={...process.env,CM_APK_PASSWORD:protect('Unprotect',readFileSync(passwordFile)).toString('utf8')}
if(!existsSync(key))run(cmd('keytool'),['-genkeypair','-alias','chuanma','-storetype','PKCS12','-keystore',key,'-storepass:env','CM_APK_PASSWORD','-keypass:env','CM_APK_PASSWORD','-keyalg','RSA','-keysize','3072','-validity','12000','-dname','CN=Chuanma Android, O=Chuanma, C=CN'],{env})
const work=mkdtempSync(join(cache,'apk-'))
const classes=join(work,'classes'),jar=join(work,'game.jar')
mkdirSync(classes)
const files=readdirSync('android').filter(s=>s.endsWith('.java')).map(s=>resolve('android',s))
run(cmd('javac'),['-J-Duser.language=en','-encoding','UTF-8','-g:none','-source','8','-target','8','-bootclasspath',android+delimiter+join(tools,'core-lambda-stubs.jar'),'-d',classes,...files])
run(cmd('jar'),['cf',jar,'-C',classes,'.'])
run(java,['-cp',join(tools,'lib/d8.jar'),'com.android.tools.r8.D8','--release','--min-api','26','--lib',android,'--output',work,jar])
for(const {key:edition,androidId,name,icon,out,html} of editions){
  const folder=join(work,edition)
  const resources=join(folder,'res'),assets=join(folder,'assets')
  for (const dir of [out,folder,assets,join(resources,'drawable-nodpi')])mkdirSync(dir,{recursive:true})
  cpSync('android/res',resources,{recursive:true})
  copyFileSync(html,join(assets,'index.html'))
  const manifest=readFileSync('android/AndroidManifest.xml','utf8').replace('@APP_ID@',androidId).replace('@VERSION@',version).replace('@APP_NAME@',name).replace('@CODE@',String(code))
  writeFileSync(join(folder,'AndroidManifest.xml'),manifest)
  const svg=readFileSync(icon,'utf8').replace('viewBox="0 0 96 96"','viewBox="-34 -34 164 164"')
  writeFileSync(join(resources,'drawable-nodpi/game_icon.png'),new Resvg(svg,{fitTo:{mode:'width',value:432}}).render().asPng())
  const raw=join(folder,'raw.apk'),aligned=join(folder,'aligned.apk'),file=join(out,name+'.apk')
  run(aapt,['compile','--dir',resources,'-o',join(folder,'res.zip')])
  run(aapt,['link','-I',android,'-o',raw,'--manifest',join(folder,'AndroidManifest.xml'),'-A',assets,join(folder,'res.zip')])
  run(cmd('jar'),['uf',raw,'-C',work,'classes.dex'])
  run(join(tools,'zipalign'+ext),['-f','-P','16','4',raw,aligned])
  run(java,[...signer,'sign','--ks',key,'--ks-key-alias','chuanma','--ks-pass','env:CM_APK_PASSWORD','--key-pass','env:CM_APK_PASSWORD','--v4-signing-enabled','false','--out',file,aligned],{env})
  run(java,[...signer,'verify','--verbose',file])
  run(join(tools,'zipalign'+ext),['-c','-P','16','4',file])
  console.log(`已签名并校验 ${file} (${androidId})`)
}
