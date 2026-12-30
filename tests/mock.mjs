import {createServer} from 'node:http'
import {once} from 'node:events'

export async function listen(server){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return `http://127.0.0.1:${server.address().port}`
}

export const testToken='synthetic-local-test'
export function mockApi(){
  const calls=[]
  let invalid=false
  let delay=0
  const api=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json')
    res.setHeader('Access-Control-Allow-Origin','*')
    res.setHeader('Access-Control-Allow-Headers','*')
    if(req.method==='OPTIONS'){res.writeHead(204).end();return}
    let raw=''
    for await (const c of req)raw+=c
    try{
      if(req.method==='GET'&&req.url.endsWith('/models')){
        if(![req.headers['x-goog-api-key'],req.headers['x-api-key'],req.headers.authorization?.replace(/^Bearer /,'')].includes(testToken)){
          res.writeHead(401).end();return
        }
        calls.push({mode:'list',game:null})
        res.end(JSON.stringify({data:[{id:'test-model'},{id:'test-model-alt'},{id:'test-model'},{id:'grok-4.7'}]}));return
      }
      const body=JSON.parse(raw)
      const mode=req.url.endsWith('/responses')?'responses':req.url.endsWith('/chat/completions')?'openai':req.url.endsWith('/messages')?'anthropic':req.url.endsWith(':generateContent')?'gemini':''
      const token=mode==='anthropic'?req.headers['x-api-key']:mode==='gemini'?req.headers['x-goog-api-key']:req.headers.authorization?.replace(/^Bearer /,'')
      if(!mode||token!==testToken||req.method!=='POST'||raw.includes(testToken)){
        res.writeHead(401).end();return
      }
      if(body.model==='missing-model'){res.writeHead(404).end(JSON.stringify({error:{code:'model_not_found',message:'bad model'}}));return}
      const prompt=mode==='gemini'?body.contents[0].parts[0].text:mode==='responses'?body.input:body.messages[0].content
      const game=prompt.includes('可选操作')?JSON.parse(prompt.split('\n')[1]):null
      const schema=body.response_format?.json_schema??body.text?.format
      calls.push({mode,game,model:body.model,range:schema?.schema?.properties?.choice?.enum,number:prompt.includes('十进制整数')})
      if(body.model==='grok-no-format'&&schema){res.writeHead(400).end(JSON.stringify({error:{message:'unsupported response_format'}}));return}
      if(body.model==='grok-auth'){res.writeHead(401).end(JSON.stringify({error:{message:'invalid_api_key '+testToken}}));return}
      if(body.model==='grok-stray'&&!prompt.includes('十进制整数')){
        res.end(JSON.stringify({choices:[{message:{content:'这是说明文字 2 豆 '+testToken}}]}));return
      }
      if(body.model?.startsWith('grok-')){
        const n=invalid?9999:game?Math.min(1,game.可选操作.length-1):2
        const reply=prompt.includes('十进制整数')?'**'+n+'**':'```json\n｛“choice”：“'+n+'”｝\n```'
        const result=mode==='responses'?{output:[{type:'reasoning',text:'0'},{type:'message',content:[{type:'output_text',text:reply}]}]}:
          {data:{choices:[{index:0,message:{role:'assistant',reasoning_content:'{"choice":0}',content:reply}}]}}
        res.end(JSON.stringify(result));return
      }
      const answer=JSON.stringify({choice:invalid?9999:0})
      if(body.model==='sse-model'){
        res.writeHead(200,{'Content-Type':'text/event-stream'})
        for(const content of [answer.slice(0,5),answer.slice(5)])res.write('data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n')
        res.end('data: [DONE]\n\n');return
      }
      const data=mode==='responses'?{output:[{type:'message',content:[{type:'output_text',text:answer}]}]}:mode==='openai'?{choices:[{message:{content:answer}}]}:
        mode==='anthropic'?{content:[{type:'text',text:answer}]}:{candidates:[{content:{parts:[{text:answer}]}}]}
      if (delay) await new Promise(done=>setTimeout(done,delay))
      res.end(JSON.stringify(data))
    }catch{res.writeHead(400).end()}
  })
  return {api,calls,badOutput:(v)=>{invalid=v},latency:(ms)=>{delay=ms}}
}
