import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {agencyHandler} from '../agency.js'

const origin='https://agency.example'
const profile={name:'Studio',greeting:'Welcome',bookingLabel:'Choose a time',
  topics:[{label:'Consultation',answer:'Meet the team.',url:'/team'}]}
const options={store:'studio',origin,profile,bookingTopics:[0],match:()=>0,copy:{bookingNote:'Intro call',more:'More',details:'Details'}}
const native={...options,bookingService:'intro'}
const bookingUrl='https://cal.com/studio/intro'
const external={...options,profile:{...profile,bookingUrl}}

async function call(handler,path='/',body){
  const req={method:body?'POST':'GET',path,body,get:()=>origin,is:()=>true}
  const res={code:200,set(){},status(code){this.code=code;return this},json(data){return {status:this.code,data}}}
  return handler(req,res)
}

test('A native service has one safe ID and cannot be combined with another appointment provider',()=>{
  for(const bookingService of ['',null,0,{},['intro'],'../admin','intro?a','a/b',' intro','A','-bad','a'.repeat(64)])
    assert.throws(()=>agencyHandler({...native,bookingService}))
  assert.doesNotThrow(()=>agencyHandler({...native,bookingService:'9-a_'+'x'.repeat(59)}))
  assert.throws(()=>agencyHandler({...external,bookingService:'intro'}))
  assert.throws(()=>agencyHandler({...native,appointments:()=>{}}))
  assert.throws(()=>agencyHandler(options))
  for(const url of ['http://agency.example','https://me@agency.example','javascript:void(0)'])
    assert.throws(()=>agencyHandler({...options,profile:{...profile,bookingUrl:url}}))
})

test('The native handler publishes a service ID and chat trigger without adding booking routes',async()=>{
  const handler=agencyHandler(native)
  const {data}=await call(handler)
  assert.equal(data.widget.agency.bookingService,'intro')
  assert.ok(!('bookingUrl' in data.widget.agency))
  for(const input of [{topic:0},{message:'Bonjour'}]){
    const reply=await call(handler,'/chat',{...input,session:randomUUID()})
    assert.equal(reply.data.booking,true)
  }
  for(const path of ['/availability','/booking-review','/book','/slots']){
    assert.equal((await call(handler,path,{})).status,404)
    assert.equal((await call(handler,path)).status,404)
  }
})

test('The external provider keeps its URL and all three calendar endpoints',async()=>{
  const handler=agencyHandler({...external,appointments:(req,res)=>res.json(req.path)})
  const {data}=await call(handler)
  assert.equal(data.widget.agency.bookingUrl,bookingUrl)
  assert.ok(!('bookingService' in data.widget.agency))
  for(const path of ['/availability','/booking-review','/book'])assert.equal((await call(handler,path,{})).data,path)
})

test('Simple widget offers a native booking only with a host callback and still supports a safe HTTPS handoff',async t=>{
  const entry=fileURLToPath(new URL('../index.js',import.meta.url))
  const js=(await build({entryPoints:[entry],bundle:true,format:'esm',write:false})).outputFiles[0].text
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER||'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  page.setDefaultTimeout(5000)
  let data=(await call(agencyHandler(native))).data
  await page.route('**/*',route=>{
    const url=route.request().url()
    if(url===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"></html>'})
    if(url===origin+'/client.js')return route.fulfill({contentType:'application/javascript',body:js})
    if(url===origin+'/api/stores/studio')return route.fulfill({json:data})
    if(url===bookingUrl)return route.fulfill({contentType:'text/html',body:'Mock calendar'})
    return route.abort()
  })
  await page.goto(origin)
  const open=withHandler=>page.evaluate(async enabled=>{
    window.widget?.destroy()
    const {mountNiwa}=await import('/client.js')
    window.widget=mountNiwa({base:location.origin,store:'studio',
      onBook:enabled?(...args)=>{window.chosen=args}:undefined})
    await window.widget.ready
    await window.widget.open()
  },withHandler)
  const button=page.getByRole('button',{name:profile.bookingLabel,exact:true})
  await open(false)
  assert.equal(await button.count(),0)
  assert.equal(await page.locator('.booking-note').count(),0)
  await open(true)
  await button.click()
  assert.deepEqual(await page.evaluate(()=>window.chosen),['intro'])
  data=(await call(agencyHandler(external))).data
  await open(true)
  await button.click()
  assert.deepEqual(await page.evaluate(()=>window.chosen),[])
  // Without a callback the original calendar opens in the chat. When it cannot load, it offers the provider's page.
  await open(false)
  await button.click()
  const provider=page.waitForEvent('popup')
  await page.getByRole('button',{name:'Open the calendar on Cal.com'}).click()
  assert.equal((await provider).url(),bookingUrl)
})
