// "Sign in with ChatGPT" for a program on the user's own computer (https://developers.openai.com/siwc/token-sharing-open-source):
// PKCE over a loopback address, a client registered on the first sign-in, a checked ID token, rotating refresh tokens.
// Nothing here prints or returns a token except accessToken(), which the request to OpenAI needs.
import {createHash,createPublicKey,randomBytes,timingSafeEqual,verify} from 'node:crypto'
import {execFile} from 'node:child_process'
import {createServer} from 'node:http'
import {hostId,read,withLock,write} from './chatgpt-store.js'

const issuer='https://auth.openai.com',accounts=issuer+'/api/accounts'
export const api='https://api.openai.com/v1'
export const usagePage='https://chatgpt.com/settings/usage'
const planScope='chatgpt.tokens.use.direct'
const scopes=['openid','profile','email','offline_access','resource.invoke',planScope]
const early=120000,patience=600000
// The refresh token is of no more use (errors-and-recovery.md).
const ended=new Set(['invalid_grant','invalid_refresh_token','token_expired','refresh_token_expired','refresh_token_invalidated','refresh_token_reused'])

export class SignedOut extends Error{}
export const signedIn=account=>!!account?.refresh_token && account.scopes?.includes(planScope)

const secret=()=>randomBytes(32).toString('base64url')
const digest=text=>createHash('sha256').update(String(text)).digest()
const same=(a,b)=>timingSafeEqual(digest(a),digest(b))

async function form(url,fields){
  const response=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams(fields)})
  const data=await response.json().catch(()=>({}))
  const code=typeof data.error==='object'?data.error?.code:data.error
  return {ok:response.ok,status:response.status,data,code:typeof code==='string'?code:''}
}

/** The claims of an ID token that OpenAI signed for this client and this attempt. */
export async function identity(token,{client,nonce}){
  const fail=()=>{throw Error('OpenAI sent a sign-in that could not be verified. Try again.')}
  const [head,body,signature,rest]=String(token).split('.')
  if(!signature || rest!==undefined)fail()
  const part=text=>{try{return JSON.parse(Buffer.from(text,'base64url'))}catch{return fail()}}
  const {alg,kid}=part(head),claims=part(body)
  if(alg!=='RS256' || !kid)fail()
  const {keys=[]}=await (await fetch(issuer+'/.well-known/jwks.json',{redirect:'error',signal:AbortSignal.timeout(20000)})).json()
  const jwk=keys.find(key=>key.kid===kid && key.kty==='RSA' && (!key.alg || key.alg==='RS256') && (!key.use || key.use==='sig'))
  if(!jwk || !verify('RSA-SHA256',Buffer.from(head+'.'+body),createPublicKey({key:jwk,format:'jwk'}),Buffer.from(signature,'base64url')))fail()
  const audience=[claims.aud].flat(),now=Date.now()/1000
  if(claims.iss!==issuer || !audience.includes(client) || (audience.length>1 || claims.azp!==undefined) && claims.azp!==client ||
    !(claims.exp>now-5) || claims.nbf>now+5 || !same(claims.nonce,nonce) || typeof claims.sub!=='string' || !claims.sub)fail()
  return claims
}

function openBrowser(url){
  const [command,...args]=process.platform==='win32'?['rundll32','url.dll,FileProtocolHandler',url]:process.platform==='darwin'?['open',url]:['xdg-open',url]
  execFile(command,args,()=>{/* Without a browser the printed address still works. */})
}

const page=(title,text)=>`<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><body style="font:18px/1.5 system-ui;max-width:32em;margin:20vh auto;padding:0 1em"><h1 style="font-size:1.4em">${title}</h1><p>${text}</p></body></html>`

/** Waits on 127.0.0.1 for the one answer that carries `state`. Everything else is turned away and changes nothing. */
async function callback(state,begin){
  const server=createServer()
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  const address='http://127.0.0.1:'+server.address().port+'/auth/callback'
  let timer
  try{
    const answer=new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('The sign-in took longer than ten minutes. Run the command again.')),patience)
      server.on('request',(req,res)=>{
        const url=URL.canParse(req.url,address)?new URL(req.url,address):null,query=url?.searchParams
        const reply=(status,title,text)=>res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',Connection:'close'}).end(page(title,text))
        if(req.method!=='GET' || url?.pathname!=='/auth/callback' || !same(query.get('state'),state))return reply(404,'Nothing here','This address only finishes a sign-in to Niwa.')
        if(query.get('error') || !query.get('code'))reply(200,'Not connected','Niwa was not allowed to use your ChatGPT plan. Go back to the terminal.')
        else reply(200,'Signed in','You can close this page and go back to the terminal.')
        resolve(query)
      })
    })
    answer.catch(()=>{})
    begin(address)
    return {address,query:await answer}
  }finally{
    clearTimeout(timer)
    server.close()
    server.closeIdleConnections()
  }
}

/** Signs in and returns the account to store. `account` is an earlier sign-in of the same person on this computer, if any. */
export async function signIn({account,browser=true,log}){
  const known=account?.client_id?account:null,state=secret(),nonce=secret(),verifier=secret()
  const {address,query}=await callback(state,redirect=>{
    const url=accounts+'/authorize?'+new URLSearchParams({
      ...(known?{client_id:known.client_id,...(known.email && {login_hint:known.email}),...(!known.scopes?.includes(planScope) && {prompt:'consent'})}
        :{client_id:'dynamic_agent_client',agent_name_hint:'Niwa'}),
      ext_agent_host_id:hostId(),response_type:'code',redirect_uri:redirect,scope:scopes.join(' '),resource:api,state,nonce,
      code_challenge_method:'S256',code_challenge:digest(verifier).toString('base64url')
    })
    log('Sign in to ChatGPT in your browser. If it did not open, copy this address:\n'+url)
    if(browser)openBrowser(url)
  })
  if(query.get('error')==='access_denied')throw Error('You did not allow Niwa to use your ChatGPT plan. Nothing was connected. Run the command again to allow it.')
  if(query.get('error') || query.has('iss') && query.get('iss')!==issuer)throw Error('OpenAI did not finish the sign-in. Run the command again.')
  const given=query.get('client_id'),client=known?.client_id??given
  if(!client || client==='dynamic_agent_client' || given && given!==client)throw Error('OpenAI did not register Niwa for this account. Run the command again.')
  const {ok,data}=await form(accounts+'/oauth/token',{grant_type:'authorization_code',client_id:client,code:query.get('code'),code_verifier:verifier,redirect_uri:address,resource:api})
  if(!ok || !data.access_token)throw Error('OpenAI did not accept the sign-in. Run the command again.')
  const claims=await identity(data.id_token,{client,nonce})
  if(known && known.subject!==claims.sub)throw Error('This is a different ChatGPT account. Add --new-account to use it instead of '+(known.email||'the earlier one')+'.')
  return {client_id:client,subject:claims.sub,email:typeof claims.email==='string'?claims.email:'',...tokens(data)}
}

const tokens=data=>({access_token:data.access_token,refresh_token:data.refresh_token??'',scopes:String(data.scope??'').split(' ').filter(Boolean),
  expires_at:Date.now()+(Number(data.expires_in)||3600)*1000})

/** A valid access token. `rejected` is one that OpenAI has just refused. */
export async function accessToken(file,rejected){
  const usable=account=>account?.access_token && account.access_token!==rejected && account.expires_at-early>Date.now()
  const {account}=read(file)
  if(usable(account))return account.access_token
  return withLock(file,async()=>{
    // Another request, or another process with this file, may have renewed it meanwhile.
    const saved=read(file),{account}=saved
    if(usable(account))return account.access_token
    if(!account?.refresh_token)throw new SignedOut()
    const {ok,data,code}=await form(accounts+'/oauth/token',{grant_type:'refresh_token',client_id:account.client_id,refresh_token:account.refresh_token,resource:api})
    if(ok && data.access_token){
      const next=tokens(data)
      write(file,{...saved,account:{...account,...next,refresh_token:next.refresh_token||account.refresh_token,scopes:next.scopes.length?next.scopes:account.scopes}})
      return data.access_token
    }
    if(!ended.has(code))throw Error('OpenAI could not renew the sign-in now.')
    write(file,{...saved,account:withoutTokens(account)})
    throw new SignedOut()
  })
}

/** What stays after a sign-out: the registration, which the next sign-in to the same account uses again. */
export const withoutTokens=({client_id,subject,email,scopes})=>({client_id,subject,email,scopes})

/** Ends the session at OpenAI. False when OpenAI did not confirm. */
export async function revoke(account){
  if(!account?.refresh_token)return true
  for(let tries=3;tries;tries--){
    const answer=await form(accounts+'/oauth/revoke',{token:account.refresh_token,token_type_hint:'refresh_token',client_id:account.client_id}).catch(()=>null)
    if(answer?.ok)return true
    if(answer && answer.status<500)return false
    await new Promise(resolve=>setTimeout(resolve,1000))
  }
  return false
}
