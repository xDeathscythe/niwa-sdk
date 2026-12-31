import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shop-fixture.mjs'
import {createNiwa} from '../api.js'

test('Opted-in pages share a tab session before chat, count each SPA route and keep ad IDs separate',async t=>{
  const {base,context,posts}=await fixture(t)
  let consent=true,ad=false
  await context.route('**/*',async route=>{
    if(!route.request().isNavigationRequest())return route.continue()
    const response=await route.fetch()
    const body=(await response.text()).replace('data-store="test"','data-store="test" data-analytics-consent="'+consent+'" data-click-id-consent="'+ad+'"')
    await route.fulfill({response,body})
  })
  const page=await context.newPage()
  const visit=path=>page.goto(base+path,{waitUntil:'networkidle'})
  const views=()=>posts.filter(([,e])=>e.type==='page_view').map(([,e])=>e)
  await visit('/shop?utm_source=site&utm_term=茶&utm_content=green&gclid=deny')
  await page.evaluate(()=>history.pushState({},'','/products'))
  await page.waitForTimeout(250)
  await page.evaluate(()=>history.replaceState({},'','/about'))
  await page.waitForTimeout(250)
  await page.evaluate(()=>history.replaceState({},'','/about#section'))
  ad=true
  await visit('/next?gclid=token-1')
  assert.deepEqual(views().map(e=>e.path),['/shop','/products','/about','/next'])
  assert.equal(new Set(views().map(e=>e.session)).size,1)
  assert.deepEqual(views()[0].campaign,{source:'site',term:'茶',content:'green'})
  assert.equal(views()[0].click,undefined)
  assert.deepEqual(views()[3].click,{consent:true,name:'gclid',value:'token-1'})
  consent=false
  await visit('/private')
  assert.equal(views().length,4)
  consent=true
  await visit('/return')
  assert.notEqual(views().at(-1).session,views()[0].session)
})

test('Reading signals follow the current article once and stop on navigation',async t=>{
  const {base,context,posts}=await fixture(t,{attributes:'lang="en" data-niwa-page-type="article"'})
  const page=await context.newPage()
  await page.clock.install()
  await page.route('**/shop',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:(await response.text()).replace('data-store="test"','data-store="test" data-analytics-consent="true"')})
  })
  await page.goto(base+'/shop',{waitUntil:'networkidle'})
  await page.clock.fastForward(5000)
  await page.evaluate(()=>{
    history.pushState({},'','/guide')
    Object.defineProperty(document.documentElement,'scrollHeight',{value:innerHeight+1000})
    Object.defineProperty(window,'scrollY',{value:600})
    for(let n=0;n<2;n++)window.dispatchEvent(new Event('scroll'))
  })
  const delivered=['engaged_view','blog_read'].map(type=>page.waitForResponse(
    response=>response.url().endsWith('/events') && response.request().postDataJSON()?.type===type,
    {timeout:5000}))
  await page.clock.fastForward(21000)
  await Promise.all(delivered)
  const signals=posts.filter(([name,e])=>name==='events' && e.type!=='page_view').map(([,e])=>e)
  assert.deepEqual(signals.map(e=>e.type).sort(),['blog_read','engaged_view','scroll_depth'])
  assert(signals.every(e=>e.path==='/guide'))
  assert.equal(signals.find(e=>e.type==='scroll_depth').depth,60)
})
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
