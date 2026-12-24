import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createNiwa} from '../api.js'

test('Measurement needs distinct consent, never reads cookies and can be withdrawn for the current session',async t=>{
  const calls=[]
  const location=Object.getOwnPropertyDescriptor(globalThis,'location')
  globalThis.location=new URL('https://shop.example/?private=value')
  const nav=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{}})
  t.after(()=>{
    if(location)Object.defineProperty(globalThis,'location',location)
    else delete globalThis.location
    if(nav)Object.defineProperty(globalThis,'navigator',nav)
    else delete globalThis.navigator
  })
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push({url,body:JSON.parse(init.body)})
    return Response.json({revoked:true})
  })
  const base='https://workspace.example',store='shop'
  const ga4={clientId:'887654321.1777711000',consent:true}
  const meta={browserId:'fb.1.1777711000000.123456',consent:true}
  const measurement={ga4:{...ga4,email:'private'},meta:{...meta,secret:'test'}}
  await createNiwa({base,store,measurement}).track('page_view')
  assert.equal(calls.length,0)
  const api=options=>createNiwa({base,store,analyticsConsent:true,measurement,...options})
  await api({measurement:{ga4:{...ga4,consent:false},meta:{...meta,browserId:'wrong'}}}).track('page_view')
  assert.equal(calls.at(-1).body.measurement,undefined)
  const client=api({})
  await client.track('page_view')
  const {body}=calls.at(-1)
  assert.deepEqual(body.measurement,{ga4,meta})
  assert(!JSON.stringify(body).includes('private'))
  await client.track('chat_open')
  assert.equal(calls.at(-1).body.measurement,undefined)
  await client.withdrawMeasurement()
  assert(calls.at(-1).url.endsWith('/measurement-stop'))
  assert.deepEqual(calls.at(-1).body,{session:body.session})
  await client.track('page_view')
  assert.equal(calls.at(-1).body.measurement,undefined)
  const num=calls.length
  navigator.globalPrivacyControl=true
  await api({}).track('page_view')
  navigator.globalPrivacyControl=false
  navigator.doNotTrack='1'
  await api({}).track('page_view')
  assert.equal(calls.length,num)
})
