// Do not keep or display model text. A proxy can echo a key, prompt or hand.
export class ReplyError extends Error {}

const key=/^(?:choice|selected_?index|action_?(?:id|index)|index|answer|选项|选择|操作编号|编号)$/i
const fail=():never=>{throw new ReplyError('模型未给出唯一、有效的操作编号')}

/** Only read the final answer. Private reasoning may mention several moves. */
function finalText(raw:string){
  let text=raw.replace(/[\u200b-\u200d\ufeff]/g,'').trim()
  // A relay can strip the leading tag but leave </think> before the answer.
  text=text.split(/<\/(?:think|thinking|analysis|reasoning)>/i).at(-1)!
  if(/<(?:think|thinking|analysis|reasoning)\b/i.test(text))return ''
  return text.replace(/```(?:json|text|javascript)?/gi,'').replace(/[`*]/g,'')
    .replace(/<\/?(?:answer|final|final_answer)>/gi,'').replace(/[“”]/g,'"').replace(/[‘’]/g,"'")
    .replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).trim()
}

export function parseChoice(raw:string,length:number){
  let text=finalText(raw)
  if(!text||text.length>16384)return fail()
  // Some relays double encode the assistant message, or escape its quotes.
  for(let i=0;i<2&&text.startsWith('"');i++){
    try{const decoded=JSON.parse(text);if(typeof decoded!=='string')break;text=finalText(decoded)}catch{break}
  }
  text=text.replace(/\\(["'])/g,'$1')
  const values:number[]=[]
  // Accept an unambiguous choice field, including fenced JSON and JSON in a sentence.
  // Never grab a position, bet, model version, example in reasoning, or generic digit.
  const fields=/[{,]\s*["']?([\w\u4e00-\u9fff]+)["']?\s*:\s*/g
  for(const match of text.matchAll(fields)){
    if(!key.test(match[1]))continue
    const value=text.slice(match.index!+match[0].length).match(/^(["']?)(\d+)\1\s*[,}]/)
    if(!value)return fail()
    values.push(Number(value[2]))
  }
  if(!values.length){
    const label=text.match(/^(?:(?:我?(?:最终)?选择(?:了)?(?:操作)?(?:编号|选项)?|(?:最终)?(?:答案|操作编号|编号|选项)|(?:my\s+)?(?:final\s+)?(?:answer|choice|index|option)|i\s+choose)\s*(?:是|为|is\b)?\s*[:=#]?\s*)?["']?(\d+)["']?[。.!]?$/i)
      ??text.match(/^(?:\\\(|\$)?\s*\\boxed\{\s*(\d+)\s*\}\s*(?:\\\)|\$)?$/)
    if(!label)return fail()
    values.push(Number(label[1]))
  }
  const n=values[0]
  if(!Number.isSafeInteger(n)||n<0||n>=length||values.some(v=>v!==n))return fail()
  return n
}

// Only final text/parsed content is allowed through, never reasoning_content,
// thinking blocks, response metadata or tool calls.
function content(value:unknown,depth=0):string{
  if(depth>8||value==null)return ''
  if(typeof value==='string'||typeof value==='number')return String(value)
  if(Array.isArray(value))return value.map(v=>content(v,depth+1)).join('')
  if(typeof value!=='object')return ''
  const part=value as Record<string,unknown>
  if(part.thought||/reason|think|analysis|tool|function|refusal/i.test(String(part.type??'')))return ''
  if(Object.keys(part).some(k=>key.test(k)&&(k!=='index'||Object.keys(part).length===1)))return JSON.stringify(part)
  return content(part.text??part.content??part.value??part.parsed,depth+1)
}

export function answerText(raw:string,serviceError:(status:number,text:string)=>Error){
  const text=raw.replace(/^\ufeff/,'').trim()
  const sse=/^[ \t]*data:/m.test(text)
  const lines=sse?text.split(/\r?\n/).map(l=>l.trim()).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trim()):[text]
  let answer='',complete='',reasoning=false
  for(const line of lines){
    if(!line||line==='[DONE]')continue
    let item
    try{item=JSON.parse(line)}catch{
      if(!sse&&/^(?:```|\d|\{|<think>|<answer>|选择|编号|操作编号|choice\b)/i.test(line))return line
      continue
    }
    if(item?.error)throw serviceError(200,line)
    // OpenAI proxies sometimes wrap the whole response in `data` or `result`.
    const d=item?.data??item?.result??item
    if(d?.error||d?.response?.error||d?.type==='error'||d?.type==='response.failed')throw serviceError(200,line)
    if(d?.answers?.move){
      const selected=d.answers.move.choice
      if(typeof selected==='string'||typeof selected==='number')answer+=String(selected)
      continue
    }
    const first=d?.choices?.[0],msg=first?.message??first?.delta??d?.message
    if(first?.finish_reason==='length'||d?.status==='incomplete'||d?.type==='response.incomplete')throw new ReplyError('模型回复被截断，请检查中转站的输出长度限制')
    if(first?.finish_reason==='content_filter'||msg?.refusal)throw new ReplyError('模型拒绝了本次请求，请核对模型或切换供应商')
    if(msg?.reasoning_content||msg?.reasoning||Array.isArray(d?.output)&&d.output.some((x:{type?:string})=>x?.type==='reasoning'))reasoning=true
    if(d?.type==='response.output_text.delta')answer+=content(d.delta)
    else if(d?.type==='response.output_text.done')complete=content(d.text)
    else if(d?.type==='response.completed')complete=content(d.response?.output_text??d.response?.output)||complete
    else if(d?.type==='response.output_item.done'&&d.item?.type==='message')complete=content(d.item)||complete
    else if(msg)answer+=content(msg.parsed)||content(msg.content)||content(msg.text)
    else if(first)answer+=content(first.text)
    else if(d?.candidates)answer+=content(d.candidates[0]?.content?.parts)
    else if(d?.delta?.type==='text_delta')answer+=content(d.delta.text)
    else if(!String(d?.type).startsWith('response.'))answer+=content(d?.output_text??d?.output??d?.response?.output??d)
  }
  const result=complete.trim()?complete:answer
  if(!result.trim())throw new ReplyError(reasoning?'只收到了推理过程，缺少最终答案':'未收到模型的最终文字，请核对模型 ID 和接口协议')
  return result
}
