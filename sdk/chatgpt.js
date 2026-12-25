// Niwa on the owner's ChatGPT plan. This program runs on the owner's computer or server and holds the ChatGPT sign-in there. It
// asks Niwa for work, sends each request to OpenAI itself and returns the events. It knows two requests, POST /v1/responses in
// the shape Niwa needs and GET /v1/models, both to api.openai.com. Whatever else Niwa asked for is refused here.
import {createHash} from 'node:crypto'
import {parseArgs} from 'node:util'
import {setTimeout as sleep} from 'node:timers/promises'
import pkg from './package.json' with {type:'json'}
import {defaultFile,hostId,protect,read,write} from './chatgpt-store.js'
import {accessToken,api,revoke,signIn,signedIn,SignedOut,usagePage,withoutTokens} from './chatgpt-signin.js'

const hub='https://hub.niwachat.com'
const parallel=8,pulse=3000,gather=120,batchSize=150000,hour=3600000
const fields=new Set(['model','input','instructions','tools','tool_choice','parallel_tool_calls','reasoning','text','include','store','stream'])
const agent='Niwa/'+pkg.version

/** The name of what does not belong into a request, or ''. */
export function unexpected(body){
  if(!body || typeof body!=='object' || Array.isArray(body))return 'body'
  const extra=Object.keys(body).find(name=>!fields.has(name))
  if(extra)return extra
  if(typeof body.model!=='string' || !/^[\w.:-]{1,100}$/.test(body.model))return 'model'
  if(body.store!==false)return 'store'
  if(body.stream!==true)return 'stream'
  if(!Array.isArray(body.input))return 'input'
  const own=tool=>tool?.type==='function' || tool?.type==='custom'
  const fine=tool=>tool?.type==='web_search' || tool?.type==='namespace' && Array.isArray(tool.tools) && tool.tools.every(own)
  return body.tools===undefined || Array.isArray(body.tools) && body.tools.every(fine)?'':'tools'
}

const asking=token=>({Authorization:'Bearer '+token,'User-Agent':agent})
/** Asks OpenAI, and once more with a renewed token when it refused this one. */
async function openai(file,send){
  const token=await accessToken(file),first=await send(token)
  if(first.status!==401)return {response:first,token}
  await first.body?.cancel()
  const next=await accessToken(file,token)
  return {response:await send(next),token:next}
}

async function models(file){
  const {response}=await openai(file,token=>fetch(api+'/models',{headers:asking(token),redirect:'error',signal:AbortSignal.timeout(20000)}))
  if(!response.ok)return []
  const {models=[]}=await response.json()
  return models.filter(model=>model?.visibility==='list' && typeof model.slug==='string').map(({slug,display_name})=>({slug,name:String(display_name||slug)}))
}

/** What went wrong at OpenAI, for the owner. An answer can quote the credential it refused, so that is taken out. */
async function refusal(response,token){
  const raw=(await response.text().catch(()=>'')).slice(0,16000).replaceAll(token,'')
  let body={}
  try{body=JSON.parse(raw)}catch{/* Not every refusal is JSON. */}
  const error=typeof body.error==='object' && body.error || {},text=value=>typeof value==='string'?value.slice(0,500):undefined
  return {status:response.status,error:{code:text(error.code)??'',param:text(error.param),message:text(error.message)??text(body.detail)??'HTTP '+response.status}}
}

/**
 * Starts answering and returns at once: {stop, done}. `done` resolves with why it ended and never rejects, so it can run inside a
 * web server. The sign-in file is made by `npx niwa-ai chatgpt`.
 */
export function startChatGPT({file=defaultFile(),log=console.log}={}){
  const stopping=new AbortController(),working=new Set()
  protect(file)

  async function niwa(step,body,seconds=20){
    const {niwa:link}=read(file)
    const response=await fetch(link.base+'/ai-runner/'+step,{method:'POST',redirect:'error',body:JSON.stringify(body),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+link.key,'User-Agent':agent},
      signal:step==='events'?AbortSignal.timeout(seconds*1000):AbortSignal.any([stopping.signal,AbortSignal.timeout(seconds*1000)])})
    if(!response.ok)throw Object.assign(Error('Niwa answered '+response.status),{status:response.status})
    return response.json()
  }

  async function hello(){
    const {account}=read(file)
    const about={email:account?.email,account:account?.subject && createHash('sha256').update(account.client_id+':'+account.subject).digest('hex')}
    try{about.models=await models(file)}catch(error){
      // Without an answer from OpenAI, Niwa keeps the list it has.
      if(error instanceof SignedOut){
        about.problem='signed_out'
        log('Your ChatGPT sign-in has ended. Sign in again with: npx niwa-ai chatgpt')
      }
    }
    await niwa('hello',about)
  }

  /** One answer in ordered batches. An empty one every three seconds says that this side is alive, and hears when nobody waits any more. */
  function reporter(job,gone){
    let seq=0,text='',head=null,done=false,wake=()=>{}
    async function post(batch){
      for(let wait=500;;wait*=2)try{return await niwa('events',batch)}catch(error){
        if([400,401,409,410,413].includes(error.status) || wait>8000)throw error
        await sleep(wait)
      }
    }
    const sent=(async()=>{
      for(;;){
        let end=Math.min(text.length,batchSize)
        if(end<text.length && /[\ud800-\udbff]/.test(text[end-1]))end--   // half of a character
        const batch={job,seq:seq++,...head,text:text.slice(0,end),done:done && end===text.length}
        text=text.slice(end)
        head=null
        await post(batch)
        if(batch.done)return
        await sleep(gather)
        if(!text && !head && !done){
          const alive=setTimeout(()=>wake(),pulse)
          await new Promise(resolve=>{wake=resolve})
          clearTimeout(alive)
        }
      }
    })().catch(()=>gone.abort())
    return {
      start(answer){head=answer;wake()},
      add(part){text+=part;wake()},
      async end(answer){if(answer)head=answer;done=true;wake();await sent}
    }
  }

  async function answer({job,body}){
    const gone=new AbortController(),report=reporter(job,gone)
    try{
      const wrong=unexpected(body)
      if(wrong)return await report.end({status:400,error:{code:'runner_refused',param:wrong}})
      const {response,token}=await openai(file,token=>fetch(api+'/responses',{method:'POST',redirect:'error',signal:gone.signal,
        headers:{...asking(token),'Content-Type':'application/json',Accept:'text/event-stream'},body:JSON.stringify(body)}))
      if(!response.ok)return await report.end(await refusal(response,token))
      report.start({status:response.status})
      const decoder=new TextDecoder()
      try{
        for await(const chunk of response.body)report.add(decoder.decode(chunk,{stream:true}))
        report.add(decoder.decode())
      }catch{
        report.add('\n\nevent: error\ndata: {"type":"error","error":{"code":"connection_lost","message":"The connection to OpenAI was lost."}}\n\n')
      }
      await report.end()
    }catch(error){
      if(gone.signal.aborted)return
      await report.end(error instanceof SignedOut?{status:401,error:{code:'runner_signed_out'}}:
        {status:502,error:{code:'runner_unreachable',message:'OpenAI could not be reached.'}})
    }
  }

  async function loop(){
    if(!read(file).niwa){
      log('This computer is not connected to Niwa. Copy the command from Settings, AI connection.')
      return 'not_connected'
    }
    let failures=0,greet=0
    while(!stopping.signal.aborted){
      try{
        if(Date.now()>=greet){
          await hello()
          greet=Date.now()+hour
        }
        while(working.size>=parallel)await Promise.race(working)
        const work=await niwa('next',{},40)
        if(failures>2)log('Niwa is connected again.')
        failures=0
        if(work.job){
          const run=answer(work).finally(()=>working.delete(run))
          working.add(run)
        }
      }catch(error){
        if(stopping.signal.aborted)break
        if(error.status===401){
          log('Niwa ended this connection. To connect again, copy a new command from Settings, AI connection.')
          return 'ended'
        }
        if(error.status===409){
          log('Niwa now runs with this sign-in in another place. This one stops.')
          return 'replaced'
        }
        if(++failures===3)log(error.status===402?'The Niwa plan of this store has ended. Waiting for it to be active again.':'No connection to Niwa or OpenAI. Trying again.')
        greet=0
        const most=error.status===402?60000:Math.min(30000,1000*2**Math.min(failures,5))
        await sleep(most/2+Math.random()*most/2,undefined,{signal:stopping.signal}).catch(()=>{})
      }
    }
    return 'stopped'
  }
  const done=loop().catch(error=>{log(error.message);return 'failed'}).then(async reason=>{await Promise.allSettled(working);return reason})
  return {stop(){stopping.abort();return done},done}
}

const usage=`niwa-ai chatgpt --code CODE [--base ORIGIN]   Connect this computer. The command with its code is in Niwa under Settings, AI connection.
niwa-ai chatgpt                                Answer again after a restart.
niwa-ai chatgpt --sign-out                     End the ChatGPT sign-in at OpenAI and delete it here.
  --new-account   Sign in with another ChatGPT account.
  --no-browser    Only print the address of the sign-in page.
  --file PATH     Keep the sign-in in this file. Use one file for each store.`

async function pair(base,code){
  const url=URL.parse(base),local=['127.0.0.1','localhost','[::1]'].includes(url?.hostname)
  if(!url || url.origin!==base || url.protocol!=='https:' && !(local && url.protocol==='http:'))throw Error('--base needs the address of your Niwa, such as '+hub)
  const response=await fetch(base+'/ai-runner/pair',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({code}),signal:AbortSignal.timeout(20000)}).catch(()=>null)
  if(response?.ok)return (await response.json()).key
  throw Error(response?.status===403?'This code was used already or is older than 15 minutes. Get a new command in Settings, AI connection. You stay signed in to ChatGPT here.':
    response?.status===402?'The Niwa plan of this store has ended.':'Niwa could not be reached at '+base+'. Try again in a moment.')
}
const storeOf=key=>key?.split('.')[0]

/** npx niwa-ai chatgpt */
export async function run(args){
  const {values:flags}=parseArgs({args,options:{code:{type:'string'},base:{type:'string',default:hub},file:{type:'string',default:defaultFile()},
    'sign-out':{type:'boolean'},'new-account':{type:'boolean'},'no-browser':{type:'boolean'},help:{type:'boolean'}}})
  if(flags.help)return console.log(usage)
  const {file}=flags,save=change=>write(file,{...read(file),...change})
  hostId()
  let {account,niwa:link}=read(file)
  if(flags['sign-out']){
    if(!account?.refresh_token)return console.log('No ChatGPT sign-in on this computer.')
    const confirmed=await revoke(account)
    save({account:withoutTokens(account)})
    return console.log(confirmed?'Signed out. Niwa cannot use your ChatGPT plan any more.':
      'The sign-in is deleted here, but OpenAI did not confirm that it ended. Disconnect Niwa in the settings of ChatGPT: '+usagePage)
  }
  if(flags.code && link && storeOf(link.key)!==storeOf(flags.code))
    throw Error('This computer already answers for another store. Add --file with another name to connect a second one.')
  if(flags['new-account'] || !signedIn(account)){
    const before=account
    account=await signIn({account:flags['new-account']?null:account,browser:!flags['no-browser'],log:console.log})
    save({account})
    if(flags['new-account'] && !await revoke(before))console.log('OpenAI did not confirm that the earlier sign-in ended. Disconnect it in the settings of ChatGPT: '+usagePage)
    if(!signedIn(account))throw Error('Your ChatGPT account is signed in, but Niwa was not allowed to use its plan. Run the command again and allow it, or use an API key in Niwa.')
    console.log('Signed in to ChatGPT'+(account.email?' as '+account.email:'')+'.')
    if(!before)console.log('You’re using your ChatGPT plan: Niwa’s AI requests count toward it. Manage usage: '+usagePage)
  }
  if(flags.code){
    link={base:flags.base,key:await pair(flags.base,flags.code)}
    save({niwa:link})
  }
  if(!link)throw Error('Copy the whole command from Niwa, Settings, AI connection. It has a one-time code.')
  const runner=startChatGPT({file})
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>runner.stop())
  console.log('Niwa answers through your ChatGPT plan while this program runs. Stop it with Ctrl+C.')
  if(await runner.done!=='stopped')process.exitCode=1
}
