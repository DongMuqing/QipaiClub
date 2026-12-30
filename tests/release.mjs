import {pick} from './pick.mjs'
import {strict as assert} from 'node:assert'
import {resolve,join} from 'node:path'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import {readFile,mkdir,mkdtemp,readdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {editions,prefix,releaseDir} from '../scripts/editions.mjs'
import {mockApi,listen,testToken} from './mock.mjs'

const run=promisify(execFile)
const jdk=process.env.JAVA_HOME
const jar=jdk?join(jdk,'bin',process.platform==='win32'?'jar.exe':'jar'):'jar'
const checks=(await readFile(join(releaseDir,'SHA256SUMS.txt'),'utf8')).trim().split(/\r?\n/)
const assets=['windows-x64.exe','android.apk','web.html','bundle.zip'].map(s=>prefix+'-'+s)
assert.deepEqual(checks.map(line=>line.split('  ')[1]).sort(),assets.slice().sort())
for(const line of checks){
  const [digest,name]=line.split('  ')
  assert.equal(createHash('sha256').update(await readFile(join(releaseDir,name))).digest('hex'),digest,name)
}
const root=await mkdtemp(resolve('.cache/unpacked-'))
const extract=async (name)=>{
  const zip=join(releaseDir,name+'.zip'),cwd=join(root,name)
  const files=(await run(jar,['tf',zip],{windowsHide:true})).stdout.split(/\r?\n/).filter(Boolean)
  assert(!files.some(f=>/(^|\/)(?:\.\.|\.cache|Profile|node_modules|signing|\.env[^/]*)(\/|$)|\.(?:jks|keystore|dpapi|pass|p12|env|log|key)$/i.test(f)))
  await mkdir(cwd);await run(jar,['xf',zip],{cwd,windowsHide:true});return cwd
}
console.log('✓ 全部独立下载文件与压缩包的 SHA-256 一致')
const mock=mockApi(),base=await listen(mock.api)
const browser=await chromium.launch({channel:'chrome',headless:true})
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const click=(p,name)=>button(p,name).click({timeout:12000})
try{
  for(const {key,name,title,archiveName} of editions){
    const cwd=await extract(archiveName)
    assert.deepEqual((await readdir(cwd)).sort(),[name+'.exe',name+'.apk',name+'.html','启动本地网页版.cmd','server.mjs','lan.mjs','第三方许可.txt'].sort())
    for(const [i,ext] of ['exe','apk','html'].entries()){
      assert((await readFile(join(cwd,name+'.'+ext))).equals(await readFile(join(releaseDir,assets[i]))),ext)
    }
    const server=spawn(process.execPath,['server.mjs','--portable'],{cwd,windowsHide:true,env:{...process.env,PORT:'0'}})
    const host=await browser.newPage({reducedMotion:'reduce'}),friend=await browser.newPage({reducedMotion:'reduce'})
    try{
      const [out]=await once(server.stdout,'data');const url=new URL(out.toString().match(/http:\/\/127.0.0.1:\d+\//)[0])
      const text=await (await fetch(url)).text()
      assert(text.includes('<title>'+title+'</title>')&&text.includes('window.chuanmaServer=true'))
      assert(['四川麻将','炸金花','德州扑克'].every(s=>text.includes(s)));assert(!text.includes(testToken))
      const body=JSON.stringify({url:base+'/v1/models',method:'GET',headers:{'Content-Type':'application/json','Authorization':'Bearer '+testToken},body:''})
      const send=origin=>fetch(new URL('api/move',url),{method:'POST',headers:{'Content-Type':'application/json','X-Table-Client':'chuanma',Origin:origin},body})
      assert.equal((await send('https://example.com')).status,403)
      assert.match(await (await send(url.origin)).text(),/test-model-alt/)
      await host.goto(url.href);await click(host,'创建房间');await pick(host.getByLabel('真人席位'),'2');await click(host,'开设房间')
      const dest=new URL(await host.locator('.lan-invite code').innerText());dest.hostname='127.0.0.1'
      await friend.goto(dest.href);await click(friend,'进入房间');await click(friend,'准备');await click(host,'开始游戏')
      await click(host,'推荐');await click(host,'确认换牌');await click(friend,'推荐');await click(friend,'确认换牌')
      await host.locator('.missing-button').first().waitFor({timeout:12000})
      await click(host,'解散确认');await click(host,'确认解散');await host.locator('.lobby').waitFor({timeout:12000})
      await friend.getByRole('alert').filter({hasText:'房间已解散'}).waitFor({timeout:6000})
      await run(join(cwd,name+'.exe'),['--self-test'],{cwd,windowsHide:true,timeout:90000,env:{...process.env,CHUANMA_TEST_PORT:new URL(base).port}})
      const report=await readFile(join(cwd,'.cache/desktop-test-'+key+'/report.txt'),'utf8')
      assert(report.includes('Model bridge: OK')&&report.includes('DPAPI: OK'))
      console.log(`✓ ${name} 从压缩包解压后验证网页版开房、准备、换牌、解散、中转与 Windows 端启动和加密存储`)
    }finally{await host.close();await friend.close();server.kill()}
  }
}finally{mock.api.close();await browser.close()}
console.log('解压测试目录 '+root)
