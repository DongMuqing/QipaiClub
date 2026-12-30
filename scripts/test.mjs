import { build } from 'esbuild'
import { createRequire } from 'node:module'
for(const name of ['rules','poker','lan','providers','dice']){
  await build({
    entryPoints:[`tests/${name}.ts`], outfile:`.cache/${name}.cjs`, platform:'node', target:'node16', format:'cjs',
    bundle:true, loader:{'.svg':'dataurl','.png':'dataurl'}, define:{ROUNDS: String(Number(process.env.ROUNDS || 200)),ALL_GAMES:'true',EXHAUSTIVE:String(process.env.EXHAUSTIVE==='1')},
  })
  createRequire(import.meta.url)(`../.cache/${name}.cjs`)
}
