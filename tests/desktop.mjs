import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { strict as assert } from 'node:assert'
import {listen,mockApi} from './mock.mjs'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {editions} from '../scripts/editions.mjs'

const {api,calls}=mockApi()
let dir
try{
  const port=new URL(await listen(api)).port
  for(const {key,name,out} of editions){
    dir='.cache/desktop-test-'+key
    calls.length=0
    await promisify(execFile)(resolve(out,name+'.exe'),['--self-test'],{windowsHide:true,timeout:90000,env:{...process.env,CHUANMA_TEST_PORT:port}})
    assert.deepEqual(calls.map(c=>c.mode),['list','openai'])
    assert.equal(calls[1].model,'grok-4.7');assert.deepEqual(calls[1].range,[0,1,2])
    const report=readFileSync(dir+'/report.txt','utf8')
    console.log(report)
  }
}catch(e){
  if(e.code===1)console.error(readFileSync(dir+'/failure.txt','utf8'))
  throw e
}finally{api.close()}
