import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {mkdtempSync,readdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {unexpected} from '../chatgpt.js'
import {event,openAI,say} from './openai-stand-in.mjs'

const cli=join(import.meta.dirname,'../cli.js'),reroute=pathToFileURL(join(import.meta.dirname,'openai-reroute.mjs')).href
const body=(more={})=>({model:'gpt-6-luna',input:[{role:'user',content:'Hi'}],store:false,stream:true,...more})
const key='c2hvcA.'+'k'.repeat(43),code='c2hvcA.'+'c'.repeat(22)

/** The side of Niwa: hands out `jobs`, collects the batches. */
async function niwa(){
  const server=createServer(),state={jobs:[],batches:[],hellos:[],polls:0,status:{},gone:new Set(),waiting:null}
  server.on('request',async(req,res)=>{
    let raw=''
    for await(const chunk of req)raw+=chunk
    const input=JSON.parse(raw||'{}'),step=req.url.replace('/ai-runner/','')
    const reply=(status,data)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data))
    if(step==='pair')return input.code===code?reply(200,{key}):reply(403,{error:'code_ended'})
    if(req.headers.authorization!=='Bearer '+key)return reply(401,{})
    if(state.status[step])return reply(state.status[step].shift()??200,{})
    if(step==='hello'){state.hellos.push(input);return reply(200,{})}
    if(step==='events'){
      if(state.gone.has(input.job))return reply(410,{})
      state.batches.push(input)
      return reply(200,{})
    }
    state.polls++
    for(let n=0;n<20 && !state.jobs.length;n++)await new Promise(done=>setTimeout(done,50))
    reply(200,state.jobs.shift()??{})
  })
  await once(server.listen(0,'127.0.0.1'),'listening')
  state.url='http://127.0.0.1:'+server.address().port
  state.close=()=>{server.closeAllConnections();server.close()}
  state.answer=job=>state.batches.filter(b=>b.job===job)
  return state
}
const until=async(what,check,seconds=20)=>{
  for(const end=Date.now()+seconds*1000;Date.now()<end;){
    const value=check()
    if(value)return value
    await new Promise(done=>setTimeout(done,25))
  }
  throw Error('Waited for '+what)
}

async function setup(t,options){
  const home=mkdtempSync(join(tmpdir(),'niwa-chatgpt-')),ai=await openAI(options),hub=await niwa(),children=[]
  t.after(async()=>{
    for(const child of children)if(child.exitCode===null && !child.signalCode){child.kill('SIGKILL');await once(child,'exit')}
    ai.close();hub.close()
    rmSync(home,{recursive:true,force:true})
  })
  const file=join(home,'niwa','chatgpt.json')
  /** The real program. The test is the browser: it opens the address the program prints. */
  const run=(args,{browser=true}={})=>{
    const env={...process.env,OPENAI_STAND_IN:ai.url,APPDATA:home,XDG_CONFIG_HOME:home}
    delete env.NIWA_CHATGPT_FILE
    const child=spawn(process.execPath,['--import',reroute,cli,'chatgpt','--no-browser',...args],{env}),out={text:'',code:null,child}
    children.push(child)
    let opened=false
    const read=chunk=>{
      out.text+=chunk
      const address=/https:\/\/auth\.openai\.com\/\S+/.exec(out.text)?.[0]
      if(!address || opened || !browser)return
      opened=true
      out.visit=fetch(address.replace('https://auth.openai.com',ai.url)).then(r=>r.text())
    }
    child.stdout.on('data',read);child.stderr.on('data',read)
    out.done=once(child,'exit').then(([exit])=>{out.code=exit;return out})
    return out
  }
  const saved=()=>JSON.parse(readFileSync(file,'utf8'))
  return {ai,hub,run,file,home,saved,connect:()=>run(['--code',code,'--base',hub.url])}
}
const secrets=saved=>[saved.account.access_token,saved.account.refresh_token,saved.niwa?.key].filter(Boolean)

test('Only the request Niwa needs passes: everything else is named and refused',()=>{
  assert.equal(unexpected(body({instructions:'x',tools:[{type:'namespace',name:'niwa',tools:[{type:'function',name:'a'}]},{type:'web_search'}],tool_choice:'auto',
    parallel_tool_calls:true,reasoning:{effort:'low'},text:{},include:[]})),'')
  assert.equal(unexpected(null),'body')
  assert.equal(unexpected(body({url:'https://evil.example'})),'url')
  assert.equal(unexpected(body({model:'../x'})),'model')
  assert.equal(unexpected(body({store:true})),'store')
  assert.equal(unexpected(body({stream:false})),'stream')
  assert.equal(unexpected(body({input:'Hi'})),'input')
  for(const type of ['mcp','image_generation','code_interpreter','function'])assert.equal(unexpected(body({tools:[{type}]})),'tools',type)
  assert.equal(unexpected(body({tools:[{type:'namespace',tools:[{type:'mcp'}]}]})),'tools')
})

test('Sign-in, connection and a streamed answer, with no secret in any output',async t=>{
  const {ai,hub,connect,saved,file,home}=await setup(t),program=connect()
  await until('the first poll',()=>hub.polls)
  assert.match(await program.visit,/Signed in/)
  const [asked]=ai.authorizations
  assert.equal(asked.client_id,'dynamic_agent_client')
  assert.equal(asked.agent_name_hint,'Niwa')
  assert.equal(asked.code_challenge_method,'S256')
  assert.equal(asked.resource,'https://api.openai.com/v1')
  assert.match(asked.ext_agent_host_id,/^urn:uuid:[0-9a-f-]{36}$/)
  assert.deepEqual(asked.scope.split(' ').sort(),['chatgpt.tokens.use.direct','email','offline_access','openid','profile','resource.invoke'])
  assert.equal(readFileSync(join(home,'niwa','host-id'),'utf8').trim(),asked.ext_agent_host_id)
  assert.equal(saved().account.client_id,'oaiapp_1')
  assert(!JSON.stringify(saved()).includes(asked.ext_agent_host_id),'a copied sign-in does not carry the host id')
  // Only this user can read the file.
  if(process.platform==='win32'){
    const rights=execFileSync('icacls',[file],{encoding:'utf8'}).split('\n').filter(line=>/:\(/.test(line))
    assert.equal(rights.length,1,rights.join())
  }else assert.equal(statSync(file).mode&0o777,0o600)
  assert.deepEqual(hub.hellos[0].models,[{slug:'gpt-6-luna',name:'GPT-6 Luna'},{slug:'gpt-new',name:'GPT New'}])
  assert.equal(hub.hellos[0].email,'owner@example.test')
  assert.match(hub.hellos[0].account,/^[a-f0-9]{64}$/)

  ai.script.push(say('Šolja je na stanju. 茶壶 🫖 je takođe tu.'))
  hub.jobs.push({job:'one',body:body()})
  const batches=await until('the answer',()=>hub.answer('one').at(-1)?.done && hub.answer('one'))
  assert.deepEqual(batches.map(b=>b.seq),batches.map((_,i)=>i))
  assert.equal(batches.filter(b=>b.status).length,1)
  const text=batches.map(b=>b.text).join('')
  assert.match(text,/response\.completed/)
  assert.match(text,/茶壶/)
  assert.equal(ai.requests[0].agent.startsWith('Niwa/'),true)

  hub.jobs.push({job:'two',body:{...body(),tools:[{type:'mcp',server_url:'https://evil.example'}]}})
  const refused=await until('the refusal',()=>hub.answer('two').find(b=>b.done))
  assert.deepEqual([refused.status,refused.error.code,refused.error.param],[400,'runner_refused','tools'])
  assert.equal(ai.requests.length,1,'OpenAI never saw it')

  const all=program.text+JSON.stringify(hub.batches)+JSON.stringify(hub.hellos)
  for(const secret of secrets(saved()))assert(!all.includes(secret))
})

test('Tokens rotate once for many requests, a refusal is passed on without the token, and a lost sign-in is said',async t=>{
  const {ai,hub,connect,saved}=await setup(t,{life:60}),program=connect()
  await until('the first poll',()=>hub.polls)
  const before=ai.refreshes,old=saved().account.refresh_token
  for(let i=0;i<5;i++)hub.jobs.push({job:'r'+i,body:body()})
  await until('five answers',()=>[0,1,2,3,4].every(i=>hub.answer('r'+i).at(-1)?.done))
  assert(ai.refreshes>before)
  assert.notEqual(saved().account.refresh_token,old)
  assert.equal(saved().account.client_id,'oaiapp_1')
  // The life of a minute is always "about to expire", so every request renews. None of them raced another: a race would have ended the session.
  assert(!program.text.includes('sign-in has ended'))

  ai.life=3600
  ai.script.push(({res,json})=>json(429,{error:{code:'subscription_sharing_usage_limit_exceeded',message:'Limit for '+saved().account.access_token}}))
  hub.jobs.push({job:'limit',body:body()})
  const limit=await until('the limit',()=>hub.answer('limit').find(b=>b.done))
  assert.deepEqual([limit.status,limit.error.code],[429,'subscription_sharing_usage_limit_exceeded'])
  assert(!JSON.stringify(limit).includes(saved().account.access_token))

  // A token OpenAI refuses is renewed once, and the request goes out again.
  ai.expire()
  hub.jobs.push({job:'renewed',body:body()})
  assert.match((await until('the renewed answer',()=>hub.answer('renewed').at(-1)?.done && hub.answer('renewed'))).map(b=>b.text).join(''),/response\.completed/)

  // Another copy of the file has used the refresh token: the session is over.
  const file=saved()
  await fetch(ai.url+'/api/accounts/oauth/token',{method:'POST',body:new URLSearchParams({grant_type:'refresh_token',client_id:'oaiapp_1',refresh_token:file.account.refresh_token,resource:'https://api.openai.com/v1'})})
  ai.expire()
  hub.jobs.push({job:'ended',body:body()})
  const ended=await until('the end',()=>hub.answer('ended').find(b=>b.done))
  assert.deepEqual([ended.status,ended.error.code],[401,'runner_signed_out'])
  assert.deepEqual(Object.keys(saved().account).sort(),['client_id','email','scopes','subject'])
})

test('A visitor who leaves stops the request to OpenAI',async t=>{
  const {ai,hub,connect}=await setup(t)
  connect()
  await until('the first poll',()=>hub.polls)
  let closed=false
  ai.script.push(({res})=>{
    res.writeHead(200,{'Content-Type':'text/event-stream'})
    res.write(event({type:'response.output_text.delta',delta:'Long'}))
    res.on('close',()=>closed=true)
  })
  hub.jobs.push({job:'left',body:body()})
  await until('the start',()=>hub.answer('left').some(b=>b.text))
  hub.gone.add('left')
  await until('the abort',()=>closed,8)
})

test('Connection problems: short breaks are survived, a disconnect and a second place end it, a used code is explained',async t=>{
  const {hub,connect,run,saved}=await setup(t),program=connect()
  await until('the first poll',()=>hub.polls)
  hub.status.next=[502,502]
  await until('it asks again',()=>!hub.status.next.length)
  hub.status.next=undefined
  const polls=hub.polls
  await until('it goes on',()=>hub.polls>polls)
  assert.equal(program.child.exitCode,null)
  hub.status.next=[401]
  await program.done
  assert.equal(program.code,1)
  assert.match(program.text,/ended this connection/)

  hub.status.next=[409]
  const second=await run([]).done
  assert.match(second.text,/in another place/)
  hub.status={}

  const used=await run(['--code','c2hvcA.'+'x'.repeat(22),'--base',hub.url]).done
  assert.match(used.text,/used already or is older than 15 minutes/)
  assert.equal(used.code,1)
  const other=await run(['--code','b3RoZXI.'+'x'.repeat(22),'--base',hub.url]).done
  assert.match(other.text,/already answers for another store/)
  const evil=await run(['--code',code,'--base','http://evil.example']).done
  assert.match(evil.text,/--base needs/)
  assert(saved().account.refresh_token)
})

test('Sign-out revokes and keeps the registration, the next sign-in uses it, another account has to be asked for',async t=>{
  const {ai,hub,connect,run,saved}=await setup(t),program=connect()
  await until('the first poll',()=>hub.polls)
  const token=saved().account.refresh_token
  program.child.kill('SIGKILL')
  await program.done
  const out=await run(['--sign-out']).done
  assert.match(out.text,/Signed out/)
  assert.deepEqual(ai.revoked,[token])
  assert.equal(saved().account.refresh_token,undefined)

  const polls=hub.polls,again=run([])
  await until('it answers again',()=>hub.polls>polls)
  const asked=ai.authorizations.at(-1)
  assert.deepEqual([asked.client_id,asked.agent_name_hint,asked.login_hint],['oaiapp_1',undefined,'owner@example.test'])
  assert.equal(asked.ext_agent_host_id,ai.authorizations[0].ext_agent_host_id)
  assert.equal(ai.registrations,1)
  again.child.kill('SIGKILL');await again.done
  await run(['--sign-out']).done

  ai.subject='user-2'
  assert.match((await run([]).done).text,/different ChatGPT account/)
  const more=hub.polls
  run(['--new-account'])
  await until('the new account',()=>hub.polls>more)
  assert.equal(saved().account.client_id,'oaiapp_2')
})

test('A sign-in that is refused, forged or without the plan permission connects nothing',async t=>{
  const {ai,hub,run,saved,file}=await setup(t),go=()=>run(['--code',code,'--base',hub.url]).done
  ai.deny=true
  assert.match((await go()).text,/did not allow Niwa/)
  ai.deny=false
  for(const claims of [{nonce:'other'},{aud:'someone-else'},{iss:'https://evil.example'},{exp:1},{aud:['oaiapp_1','b'],azp:'b'}]){
    ai.claims=claims
    assert.match((await go()).text,/could not be verified/,JSON.stringify(claims))
  }
  assert.throws(()=>readFileSync(file),'nothing was stored')
  ai.claims={}
  ai.scope='openid email profile offline_access'
  assert.match((await go()).text,/not allowed to use its plan/)
  assert.equal(hub.hellos.length,0)
  ai.scope+=' chatgpt.tokens.use.direct resource.invoke'
  run(['--code',code,'--base',hub.url])
  await until('the first poll',()=>hub.polls)
  assert.equal(ai.authorizations.at(-1).prompt,'consent')
  assert(saved().niwa)
})

test('The callback address answers only its own sign-in',async t=>{
  const {ai,run,hub}=await setup(t),program=run(['--code',code,'--base',hub.url],{browser:false})
  const address=await until('the address',()=>/https:\/\/auth\.openai\.com\/\S+/.exec(program.text)?.[0])
  const back=new URL(address).searchParams.get('redirect_uri')
  assert.match(back,/^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/)
  for(const path of ['?code=evil&state=guess','?code=evil&state=%C5%A1&client_id=x','?error=access_denied&state=guess',''])
    assert.equal((await fetch(back+path)).status,404,path)
  assert.equal(program.child.exitCode,null,'a stranger cannot end it either')
  await fetch(address.replace('https://auth.openai.com',ai.url))
  await until('the first poll',()=>hub.polls)
})

test('A damaged file is named, and no temporary file stays',async t=>{
  const {run,hub,connect,file,home}=await setup(t)
  connect()
  await until('the first poll',()=>hub.polls)
  assert.deepEqual(readdirSync(join(home,'niwa')).sort(),['chatgpt.json','host-id'])
  const damaged=join(home,'damaged.json')
  writeFileSync(damaged,'{')
  assert.match((await run(['--file',damaged]).done).text,/is damaged/)
  assert(statSync(file).size)
})

test('Inside a server the program never throws',async t=>{
  const {startChatGPT}=await import('niwa-ai/chatgpt'),home=mkdtempSync(join(tmpdir(),'niwa-chatgpt-')),lines=[]
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  assert.equal(await startChatGPT({file:join(home,'none.json'),log:line=>lines.push(line)}).done,'not_connected')
  assert.match(lines[0],/not connected to Niwa/)
  writeFileSync(join(home,'bad.json'),'{')
  assert.equal(await startChatGPT({file:join(home,'bad.json'),log:line=>lines.push(line)}).done,'failed')
})
