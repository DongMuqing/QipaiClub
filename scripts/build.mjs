import {build} from 'esbuild'
import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve,dirname} from 'node:path'
import {editions,version} from './editions.mjs'

export async function bundle(key='full') {
  const edition=editions.find(v=>v.key===key)
  const result = await build({
    entryPoints:['src/main.tsx'], bundle:true, minify:true, format:'iife', target:['chrome104','safari16.4','firefox115'],
    define:{'process.env.NODE_ENV':'"production"',ALL_GAMES:String(edition.full),APP_VERSION:JSON.stringify(version)}, write:false, outdir:'dist', loader:{'.svg':'dataurl','.png':'dataurl'},
    jsx:'automatic', legalComments:'inline', charset:'utf8', logLevel:'warning',
  })
  const text = type => result.outputFiles.find(f=>f.path.endsWith(type)).text
  const favicon = (await readFile(edition.icon)).toString('base64')
  const licenses = await Promise.all(['react','react-dom','scheduler','lucide-react','jsqr'].map(async pkg=>pkg+'\n'+await readFile(`node_modules/${pkg}/LICENSE`,'utf8')))
  licenses.push('@lobehub/icons-static-svg\n'+await readFile('src/art/icons-LICENSE.txt','utf8'))
  licenses.push('Magpie · 供应商接口参考及部分服务图标\n'+await readFile('src/art/magpie-LICENSE.txt','utf8'))
  licenses.push('qrcode-generator\n'+await readFile('src/art/qr-LICENSE.txt','utf8'))
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#fcfaf4">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src 'self' blob:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; base-uri 'none'; form-action 'none';">
<title>${edition.title}</title>
<link rel="icon" href="data:image/svg+xml;base64,${favicon}">
<style>${text('.css')}</style></head><body><div id="root"></div>
<script>/*SERVER*/${text('.js').replace(/<\/script/gi,'<\\/script')}</script></body>
<!--${licenses.join('\n\n').replace(/--/g,'—')}--></html>`
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  for (const {key,full,html} of editions){
    await mkdir(dirname(html),{recursive:true})
    const content=await bundle(key)
    if(!['四川麻将','炸金花','德州扑克'].every(game=>content.includes(game)))throw new Error('缺少游戏入口')
    await writeFile(html,content)
    if(full)await writeFile('dist/index.html',content)
    console.log(`已生成 dist/${key}/index.html (${Math.round(Buffer.byteLength(content)/1024)} KB)`)
  }
}
