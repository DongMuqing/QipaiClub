import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {join,resolve,relative} from 'node:path'
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,readdirSync,statSync,mkdtempSync} from 'node:fs'
import {editions,releaseDir,prefix} from './editions.mjs'
const jdk=process.env.JAVA_HOME
const jar=jdk?join(jdk,'bin',process.platform==='win32'?'jar.exe':'jar'):'jar'
const hash=(file)=>createHash('sha256').update(readFileSync(file)).digest('hex')
const listing=[]
const note=file=>listing.push(`${hash(file)}  ${relative(releaseDir,file).replaceAll('\\','/')}`)
const work=mkdtempSync(resolve('.cache/archive-'))
function gather(dir,key){
  const path=join(dir,key)
  if(statSync(path).isDirectory())return readdirSync(path).sort().flatMap(f=>gather(dir,join(key,f)))
  if(/\.(?:jks|keystore|p12|pass|dpapi|idsig|log|bin|pem|key|env)$/i.test(key)||/(^|[\\/])(\.cache|\.git|node_modules|profile|tokens|\.env[^\\/]*)([\\/]|$)/i.test(key))throw new Error('禁止打包 '+key)
  return [key.replaceAll('\\','/')]
}
function archive(name,dir,items){
  const zip=join(releaseDir,name+'.zip')
  const files=items.flatMap(entry=>gather(dir,entry))
  const dest=join(work,name);mkdirSync(dest)
  execFileSync(jar,['cfM',zip,...files],{cwd:dir,windowsHide:true})
  execFileSync(jar,['xf',zip],{cwd:dest,windowsHide:true})
  for(const item of files)if(hash(join(dir,item))!==hash(join(dest,item)))throw new Error('压缩包文件校验失败 '+item)
  note(zip)
  console.log(`${name}.zip (${files.length} 个文件，解压后内容已校验)`)
}
for(const {key,name,archiveName,out,html} of editions){
  const file=join(out,name+'.html')
  if(hash(html)!==hash(file))throw new Error('请先构建最新桌面版')
  const apk=join(out,name+'.apk'),exe=join(out,name+'.exe')
  const content=readFileSync(file)
  if(!readFileSync(exe).includes(content))throw new Error('EXE 内嵌网页与当前构建不匹配')
  const apkCheck=join(work,key);mkdirSync(apkCheck)
  execFileSync(jar,['xf',apk,'assets/index.html','classes.dex'],{cwd:apkCheck,windowsHide:true})
  if(hash(join(apkCheck,'assets/index.html'))!==hash(file)||!statSync(join(apkCheck,'classes.dex')).size)throw new Error('APK 内容与当前构建不匹配')
  for(const [source,suffix] of [[exe,'windows-x64.exe'],[apk,'android.apk'],[file,'web.html']]){
    const target=join(releaseDir,prefix+'-'+suffix)
    copyFileSync(source,target)
    if(hash(source)!==hash(target))throw new Error('独立下载文件校验失败 '+suffix)
    note(target)
  }
  archive(archiveName,out,[name+'.exe',name+'.apk',name+'.html','启动本地网页版.cmd','server.mjs','lan.mjs','第三方许可.txt'])
}
writeFileSync(join(releaseDir,'SHA256SUMS.txt'),listing.join('\r\n')+'\r\n')
console.log('Windows、Android、浏览器三端内嵌内容一致，已输出 SHA256SUMS.txt。')
console.log('解压检查目录 '+work)
