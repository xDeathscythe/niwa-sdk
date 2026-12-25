// A local stand-in for auth.openai.com and api.openai.com, as the pages under developers.openai.com/siwc describe them. It checks what
// OpenAI checks: PKCE, the redirect address, one use of a code, rotation of refresh tokens, and the limits of the plan route.
import {createHash,createSign,generateKeyPairSync,randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'

const scopes='chatgpt.tokens.use.direct email offline_access openid profile resource.invoke'
const forbidden=['background','conversation','max_output_tokens','max_tool_calls','metadata','moderation','multi_agent','previous_response_id','prompt',
  'prompt_cache_retention','safety_identifier','temperature','top_logprobs','top_p','truncation','user']

export function refusedBody(body){
  if(body.store!==false)return 'store'
  if(body.stream!==true)return 'stream'
  if(!Array.isArray(body.input))return 'input'
  const field=forbidden.find(name=>name in body)
  if(field)return field
  if(body.input.some(item=>item.role==='system'))return 'input.role'
  const spaces=new Map((body.tools??[]).filter(t=>t.type==='namespace').map(t=>[t.name,t.tools.map(f=>f.name)]))
  if((body.tools??[]).some(tool=>!['namespace','web_search'].includes(tool.type)))return 'tools'
  if(body.input.some(item=>item.type==='function_call' && !item.namespace))return 'input.namespace'
  if(spaces.size && body.input.some(item=>item.type==='function_call' && !spaces.has(item.namespace)))return 'input.namespace'
  return ''
}
export const event=data=>'event: '+data.type+'\ndata: '+JSON.stringify(data)+'\n\n'
export const say=text=>[{type:'message',id:'msg_'+randomUUID(),role:'assistant',content:[{type:'output_text',text}]}]
export const call=(name,args,call_id='call_'+randomUUID())=>[{type:'function_call',id:'fc_'+randomUUID(),call_id,name,namespace:'niwa',arguments:JSON.stringify(args)}]

export async function openAI({scope=scopes,life=3600,deny=false}={}){
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),kid=randomUUID()
  const codes=new Map(),refresh=new Map(),access=new Set(),server=createServer(),state={
    requests:[],script:[],refreshes:0,registrations:0,revoked:[],authorizations:[],aborted:0,claims:{},subject:'user-1',email:'owner@example.test',scope,deny,life,
    models:[{slug:'gpt-6-luna',display_name:'GPT-6 Luna',visibility:'list'},{slug:'gpt-new',display_name:'GPT New',visibility:'list'},{slug:'gpt-hidden',display_name:'Hidden',visibility:'hide'}],
    expire(){access.clear()}
  }
  const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
  const jwt=claims=>{
    const text=b64({alg:'RS256',kid,typ:'JWT'})+'.'+b64(claims)
    return text+'.'+createSign('RSA-SHA256').update(text).sign(privateKey,'base64url')
  }
  const grant=(client,nonce)=>{
    const token='at-'+randomUUID(),next='rt-'+randomUUID()
    access.add(token);refresh.set(next,client)
    return {access_token:token,refresh_token:next,token_type:'Bearer',expires_in:state.life,scope:state.scope,
      ...(nonce && {id_token:jwt({iss:'https://auth.openai.com',aud:client,sub:state.subject,email:state.email,nonce,iat:Date.now()/1000|0,exp:(Date.now()/1000|0)+3600,...state.claims})})}
  }
  server.on('request',async(req,res)=>{
    const url=new URL(req.url,'http://stand.in')
    let raw=''
    for await(const chunk of req)raw+=chunk
    const json=(status,body)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(body))
    if(url.pathname==='/api/accounts/authorize'){
      const q=Object.fromEntries(url.searchParams),back=new URL(q.redirect_uri)
      state.authorizations.push(q)
      if(back.protocol!=='http:' || back.hostname!=='127.0.0.1' || back.pathname!=='/auth/callback')return json(400,{error:'invalid_redirect'})
      if(state.deny)back.search=new URLSearchParams({error:'access_denied',state:q.state})
      else{
        const fresh=q.client_id==='dynamic_agent_client'
        if(fresh)state.registrations++
        const client=fresh?'oaiapp_'+state.registrations:q.client_id,code=randomUUID()
        codes.set(code,{client,...q})
        back.search=new URLSearchParams({code,state:q.state,scope:state.scope,...(fresh && {client_id:client})})
      }
      return res.writeHead(302,{location:back.href}).end()
    }
    if(url.pathname==='/api/accounts/oauth/token'){
      const f=Object.fromEntries(new URLSearchParams(raw))
      if(f.resource!=='https://api.openai.com/v1')return json(400,{error:'invalid_target'})
      if(f.grant_type==='authorization_code'){
        const q=codes.get(f.code)
        codes.delete(f.code)
        if(!q || q.client!==f.client_id || q.redirect_uri!==f.redirect_uri || createHash('sha256').update(f.code_verifier).digest('base64url')!==q.code_challenge)
          return json(400,{error:'invalid_grant'})
        return json(200,grant(q.client,q.nonce))
      }
      state.refreshes++
      if(refresh.get(f.refresh_token)!==f.client_id)return json(400,{error:{code:'refresh_token_reused'}})
      refresh.delete(f.refresh_token)
      return json(200,grant(f.client_id))
    }
    if(url.pathname==='/api/accounts/oauth/revoke'){
      const f=Object.fromEntries(new URLSearchParams(raw))
      refresh.delete(f.token);state.revoked.push(f.token)
      return res.writeHead(200).end()
    }
    if(url.pathname==='/.well-known/jwks.json')return json(200,{keys:[{...publicKey.export({format:'jwk'}),kid,use:'sig',alg:'RS256'}]})
    if(!access.has(req.headers.authorization?.replace('Bearer ','')))return json(401,{error:{code:'token_expired',message:'Refused '+req.headers.authorization}})
    if(url.pathname==='/v1/models')return json(200,{models:state.models})
    if(url.pathname!=='/v1/responses' || req.method!=='POST')return json(403,{error:{code:'subscription_sharing_route_not_supported'}})
    const body=JSON.parse(raw),bad=refusedBody(body)
    state.requests.push({body,agent:req.headers['user-agent']})
    if(bad)return json(400,{error:{code:'subscription_sharing_unsupported_capability',param:bad,message:'Unsupported'}})
    const step=state.script.shift()??say('Fine.')
    if(typeof step==='function')return step({body,res,json})
    res.writeHead(200,{'Content-Type':'text/event-stream'})
    for(const item of step){
      if(item.type==='message')for(const part of item.content[0].text.match(/.{1,12}/gsu)){
        res.write(event({type:'response.output_text.delta',delta:part}))
        await new Promise(done=>setTimeout(done,5))
      }
      res.write(event({type:'response.output_item.done',item}))
    }
    res.end(event({type:'response.completed',response:{id:'resp_'+randomUUID(),status:'completed',output:step,usage:{input_tokens:5,output_tokens:5}}}))
  })
  await once(server.listen(0,'127.0.0.1'),'listening')
  state.url='http://127.0.0.1:'+server.address().port
  state.close=()=>{server.closeAllConnections();server.close()}
  return state
}
