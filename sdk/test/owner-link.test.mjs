import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {ownerLink} from '../owner-link.js'

const base='https://niwa.example',store='test-studio',token='A'.repeat(43),ticket='B'.repeat(43)
const options={base,store,token},payload={store,ticket,expiresIn:60}

test('A server grant stays in the authorization header and only the one-use ticket enters the URL fragment',async t=>{
  const calls=[]
  const server=createServer(async(req,res)=>{
    let body=''
    for await(const chunk of req)body+=chunk
    calls.push([req.method,req.url,req.headers.authorization,req.headers.cookie,req.headers.referer,JSON.parse(body)])
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify(payload))
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  const origin='http://127.0.0.1:'+server.address().port
  assert.equal(await ownerLink({...options,base:origin}),origin+'/dashboard/'+store+'#'+ticket)
  assert.deepEqual(calls,[['POST','/api/owner-link','Bearer '+token,undefined,undefined,{store}]])
})

test('Invalid origins, grants and store IDs fail before any request, including in a browser environment',async t=>{
  const stub=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected request')})
  for(const bad of ['http://niwa.example','http://127.0.0.1.example','https://user:'+token+'@niwa.example',
    base+'/',base+'/path',base+'?x=1',base+'#abc',' '+base,'invalid:'+token]){
    await assert.rejects(ownerLink({...options,base:bad}),e=>!String(e).includes(token))
  }
  for(const invalid of [{store:'../store'},{store:'a?b'},{token:ticket+'='},{token:'short'},{token:ticket.slice(1)+'\n'}])
    await assert.rejects(ownerLink({...options,...invalid}))
  globalThis.window={}
  t.after(()=>{delete globalThis.window})
  await assert.rejects(ownerLink(options),/require a server/)
  assert.equal(stub.mock.callCount(),0)
})

test('The SDK accepts only a successful response bound to the exact endpoint and merchant',async t=>{
  const url=base+'/api/owner-link'
  function response(body=payload,status=200,source=url,redirected=false,type='application/json'){
    const res=new Response(JSON.stringify(body),{status,headers:{'content-type':type}})
    return Object.defineProperties(res,{url:{value:source},redirected:{value:redirected}})
  }
  let next=response()
  const fetcher=t.mock.method(globalThis,'fetch',async()=>next)
  assert.equal(await ownerLink(options),base+'/dashboard/'+store+'#'+ticket)
  const [target,request]=fetcher.mock.calls[0].arguments
  assert.equal(target,url)
  assert.equal(request.redirect,'error')
  assert.equal(request.credentials,'omit')
  assert.equal(request.cache,'no-store')
  assert.equal(request.referrerPolicy,'no-referrer')
  const denied=()=>assert.rejects(ownerLink(options),{message:'Could not create an owner link'})
  for(next of [response(null),response({}),response({...payload,ticket:token}),response({...payload,ticket:'x'}),
    response({...payload,store:'elsewhere'}),response({...payload,expiresIn:'60'}),response({...payload,expiresIn:120}),
    response({...payload,url:base}),response(payload,401),response(payload,302),response(payload,200,url,true),
    response(payload,200,'https://other.example/api/owner-link'),response(payload,200,url,false,'text/html')])await denied()
  fetcher.mock.mockImplementation(async()=>{throw Error(token)})
  await denied()
})
