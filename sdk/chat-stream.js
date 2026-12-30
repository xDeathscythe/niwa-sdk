const pause=(ms,signal)=>new Promise((done,fail)=>{
  const timer=setTimeout(done,ms)
  signal?.addEventListener('abort',()=>{clearTimeout(timer);fail(signal.reason)},{once:true})
})
// A dropped connection and a gateway that lost the Hub are worth another try. An answered error is final.
const lost=error=>error.dropped===true || [502,504].includes(error.status)

// Reads early cards and phrases, then the answer. A server or proxy that does not stream sends the same answer at once.
async function read(response,onPreview){
  if(!(response.headers.get('content-type')||'').includes('application/x-ndjson')){
    const data=await response.json().catch(()=>({}))
    if(!response.ok)throw Object.assign(new Error(data.error||'Niwa request failed ('+response.status+')'),{status:response.status})
    return data
  }
  const lines=line=>{
    if(!line.trim())return
    const frame=JSON.parse(line)
    if(frame.preview)onPreview?.(frame.preview)
    else if(frame.done)return frame.done
    else throw Object.assign(new Error(frame.error||'Niwa request failed'),{status:frame.status})
  }
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let buffer=''
  for(;;){
    const {done,value}=await reader.read()
    buffer+=decoder.decode(value,{stream:!done})
    const parts=buffer.split('\n')
    buffer=done?'':parts.pop()
    for(const part of parts){
      const answer=lines(part)
      if(answer)return answer
    }
    if(done)throw Object.assign(new Error('Connection lost'),{dropped:true})
  }
}

// The request ID stays the same on every try, so the Hub returns the running or finished turn instead of starting another.
export async function sendChat(url,body,{signal,onPreview,locale}={}){
  const payload=JSON.stringify({...body,requestId:crypto.randomUUID()})
  const deadline=AbortSignal.timeout(90000)
  const stop=signal && AbortSignal.any?AbortSignal.any([deadline,signal]):signal||deadline
  for(let attempt=0;;attempt++){
    try{
      const response=await fetch(url,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
        cache:'no-store',headers:{'Content-Type':'application/json',...(locale && {'Accept-Language':locale})},body:payload,signal:stop})
        .catch(error=>{throw Object.assign(error,{dropped:true})})
      return await read(response,onPreview).catch(error=>{
        throw error.status?error:Object.assign(error,{dropped:true})
      })
    }catch(error){
      stop.throwIfAborted()
      if(!lost(error) || attempt===3)throw error
      await pause(500*3**attempt,stop)
    }
  }
}
