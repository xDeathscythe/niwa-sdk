import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {createNiwa} from '../index.js'
import {labels} from '../labels.js'
import {chatFile,choose,closeProduct,openChat,send} from './chat-page.mjs'

const base='http://127.0.0.1:4447'
const product='cup-250'
const choices=['250','400'].map(size=>({
  id:'cup-'+size,title:'Dune cup',currency:'EUR',stock:3,price:3600,kind:'product',
  variant:{groupId:'cup',options:[{name:'Volume',value:size+' ml'}]}
}))
const english=labels.en
const lesson={id:'lesson',storeId:'studio',title:'Pottery lesson',kind:'service',source:'native',stock:1,durationMinutes:30,price:0,currency:'EUR'}

import {silence,syntheticVoice} from './synthetic-voice.mjs'

async function fixture(t,settings={},viewport={width:390,height:760}) {
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER || 'chrome',
    args:['--disable-background-networking','--use-fake-device-for-media-stream','--mute-audio']})
  const dir=process.env.NIWA_VOICE_VIDEO
  const page=await browser.newPage({viewport,...(dir && {recordVideo:{dir,size:viewport}})})
  page.setDefaultTimeout(6500)
  const state={limit:180,next:[],widget:{voice:{enabled:true,local:true,maxSeconds:180},...settings}}
  const sent=[],errors=[]
  t.after(async()=>{await page.context().close();await browser.close();assert.deepEqual(errors,[])})
  page.on('pageerror',e=>errors.push(e.message))
  await syntheticVoice(page)
  await page.route('**/*',async route=>{
    const req=route.request()
    const url=new URL(req.url())
    if(url.origin!==base)return route.abort()
    const op=url.pathname.split('/').at(-1)
    if(op==='shop')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><script defer src="/embed.js" data-store="studio"></script></html>'})
    const chat=chatFile(url.pathname)
    if(chat)return route.fulfill(chat)
    if(op==='studio')return route.fulfill({json:{store:{id:'studio',name:'Studio',currency:'EUR'},widget:state.widget,products:[...choices,lesson],delivery:{pickup:true,zones:[]}}})
    if(op==='slots')return route.fulfill({json:{slots:['2030-01-01T10:00:00.000Z']}})
    if(req.method()!=='POST')return route.fulfill({body:''})
    const body=req.postDataJSON()
    sent.push({op,body})
    let json={}
    if(op==='voice-start'){
      if(state.holdStart)await state.holdStart.promise
      json={callId:crypto.randomUUID(),expiresAt:new Date(Date.now()+state.limit*1000).toISOString(),maxSeconds:state.limit}
    }
    if(op==='voice-turn'){
      if(state.holdTurn)await state.holdTurn.promise
      json=state.next.shift() || {text:'',language:'en'}
    }
    if(op==='voice-ping'){
      state.pingReceived?.resolve()
      if(state.holdPing)await state.holdPing.promise
      if(state.revoked)return route.fulfill({status:403,json:{error:'revoked'}})
      json={active:true}
    }
    if(op==='voice-end')json={ended:true}
    if(op==='chat')json={reply:'Text works',products:[]}
    if(op==='quote')json={subtotal:3600,tax:0,shipping:0,total:3600,currency:'EUR'}
    if(op==='handoff'||op==='replies')json={human:!!state.human,waiting:false,replies:[],cursor:0}
    return route.fulfill({json})
  })
  const w=page.locator('[data-niwa]')
  const button=name=>w.getByRole('button',{name,exact:true})
  const click=async name=>button(name).click()
  const media=()=>page.evaluate(()=>window.media())
  const talk=()=>page.evaluate(()=>window.talk())
  const start=async (action=english.voiceCall)=>{
    await click(action)
    await w.locator('.voice').getByRole('button',{name:english.yes}).click()
    await w.getByText(english.voiceListening,{exact:true}).waitFor()
  }
  await page.goto(base+'/shop?niwa_offer='+product)
  // The offer from the link is open first. Closing it keeps it as the subject of the conversation.
  await openChat(w)
  await w.getByRole('button',{name:english.add}).waitFor()
  await closeProduct(w)
  return {page,w,sent,state,button,click,media,talk,start}
}

test('voice APIs reuse a chat session and generate a unique turn ID per utterance',async t=>{
  const calls=[]
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(init.credentials,'omit')
    assert.ok(!url.includes('?'))
    calls.push(JSON.parse(init.body))
    return Response.json({})
  })
  const api=createNiwa({base,store:'studio'})
  assert.throws(()=>api.voiceStart({mode:'call',locale:'en'}))
  assert.throws(()=>api.voiceStart({mode:'other',locale:'en',consent:true}))
  assert.throws(()=>api.voiceTurn({callId:'one',pcm:'short'}))
  await api.chat('Hi')
  await api.voiceStart({mode:'call',locale:'en',consent:true,email:'ignored'})
  for(let i=0;i<2;i++)await api.voiceTurn({callId:'one',pcm:Buffer.alloc(9600).toString('base64'),turnId:'ignored'})
  await api.voiceEnd('one')
  assert.ok(calls.every(c=>c.session===calls[0].session))
  assert.deepEqual(Object.keys(calls[1]).sort(),['consent','locale','mode','session'])
  assert.notEqual(calls[2].turnId,calls[3].turnId)
  assert.match(calls[2].turnId,/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/)
  assert.deepEqual(calls[4],{callId:'one',session:calls[0].session})
})

test('dictation requires permission and appends editable unsent text to the existing draft',async t=>{
  const {w,click,sent,state,media,talk,start}=await fixture(t)
  const input=w.locator('textarea')
  await input.fill('Please')
  await click(english.voiceDictate)
  await click(english.no)
  assert.equal((await media()).opened,0)
  assert.equal(sent.length,0)
  state.next.push({text:'compare the two cups',language:'en'})
  await start(english.voiceDictate)
  const ended=w.page().waitForResponse(r=>r.url().endsWith('/voice-end'))
  await talk()
  await ended
  await w.page().waitForFunction(()=>window.media().live===0)
  assert.equal(await input.inputValue(),'Please compare the two cups')
  assert.deepEqual(sent.map(c=>c.op),['voice-start','voice-turn','voice-end'])
  assert.equal(sent[0].body.mode,'dictate')
  assert.equal(sent[1].body.productId,product)
  assert.equal(sent[1].body.client,undefined)
  await input.fill('My edited question')
  await click(english.send)
  await w.getByText('Text works').waitFor()
  assert.equal(sent.at(-1).body.message,'My edited question')
  assert.equal(sent.at(-1).body.session,sent[0].body.session)
})

test('voice turns continue through silence, honor the exact variant and wait for playback',async t=>{
  const {page,w,click,sent,state,media,talk,start}=await fixture(t)
  state.next.push(
    {text:'',language:'en'},
    {text:'How large?',reply:'The small cup.',language:'en',products:choices,audio:silence()},
    {text:'And the other one?',reply:'The larger cup.',language:'en',products:choices,audio:silence()}
  )
  await start()
  await click(english.voiceMute)
  assert.equal((await media()).live,0)
  await w.getByText(english.voiceMuted,{exact:true}).waitFor()
  await click(english.voiceUnmute)
  await page.waitForFunction(()=>window.media().live===1)
  const silent=page.waitForResponse(r=>r.url().endsWith('/voice-turn'))
  await talk()
  await silent
  assert.equal(await w.locator('.niwa-message--user').count(),0)
  await page.waitForTimeout(230)
  await talk()
  await page.waitForFunction(()=>document.querySelector('[data-niwa-panel=voice]').shadowRoot.querySelector('meter').value>0)
  await w.locator('.niwa-product-tile__open').first().click()
  await choose(w,'400 ml')
  await closeProduct(w)
  await w.getByText('The small cup.').waitFor()
  await page.waitForFunction(()=>window.media().played===1)
  await w.getByText(english.voiceListening,{exact:true}).waitFor()
  await page.waitForTimeout(220)
  await talk()
  await w.getByText('The larger cup.').waitFor()
  await page.waitForFunction(()=>window.media().played===2)
  assert.match(await w.getByRole('timer').textContent(),/^\d\d:\d\d \/ 03:00$/)
  const turns=sent.filter(c=>c.op==='voice-turn').map(c=>c.body)
  assert.equal(new Set(turns.map(c=>c.turnId)).size,3)
  assert.deepEqual(turns.map(c=>c.productId),[product,product,'cup-400'])
  assert.ok(turns.every(c=>c.callId===turns[0].callId && Buffer.from(c.pcm,'base64').length>=9600))
  const ended=page.waitForResponse(r=>r.url().endsWith('/voice-end'))
  await click(english.voiceEnd)
  await ended
  await w.getByText(english.voiceEnded).waitFor()
  assert.deepEqual(await media(),{opened:2,live:0,played:2})
  assert.equal(sent.filter(c=>c.op==='voice-end').length,1)
  assert.equal(sent.filter(c=>c.op==='chat'||c.op==='checkout').length,0)
})

for(const width of [360,1280])test('A spoken request updates the cart, offers cancellable navigation and opens the calendar at '+width,async t=>{
  const {page,w,sent,state,media,talk,start}=await fixture(t,{},{width,height:800})
  state.next.push(
    {text:'Add two cups',reply:'Check the quantity here.',language:'en',audio:silence(),actions:[{type:'add',productId:product,quantity:2,offer:choices[0]}]},
    {text:'Show delivery',reply:'Here it is.',language:'en',audio:silence(),actions:[{type:'page',url:base+'/delivery',title:'Delivery'}]},
    {text:'Book a class',reply:'Choose a time.',language:'en',actions:[{type:'booking',productId:lesson.id,offer:lesson}]}
  )
  await start()
  await talk()
  await w.getByText(english.added,{exact:true}).waitFor()
  assert.equal(await w.locator('.niwa-sdk-cart').textContent(),'Cart (2)')
  await w.getByText(english.voiceListening,{exact:true}).waitFor()
  await page.waitForTimeout(220)
  await talk()
  await w.locator('[data-code="sdk-stay"]').click()
  await w.getByText(english.voiceListening,{exact:true}).waitFor()
  for(const name of [english.voiceMute,english.voiceEnd]){
    const control=w.getByRole('button',{name,exact:true})
    const delta=await control.evaluate(button=>{
      const box=button.getBoundingClientRect(),icon=button.querySelector('svg').getBoundingClientRect()
      const log=button.getRootNode().host.parentElement.getBoundingClientRect()
      return Math.max(log.top-box.top,box.bottom-log.bottom,Math.abs(box.width-box.height),
        Math.abs((icon.left-box.left)-(icon.top-box.top)),Math.abs((box.bottom-icon.bottom)-(icon.top-box.top)))
    })
    assert.ok(delta<=.7,name+' must stay visible and centered, error '+delta)
  }
  await page.waitForTimeout(220)
  await talk()
  await w.locator('.niwa-scheduler__step--date').waitFor()
  const turns=sent.filter(c=>c.op==='voice-turn').map(c=>c.body.client)
  assert.deepEqual(turns[0],{can:['cart','page','booking','notify'],cart:[]})
  assert.deepEqual(turns[1].cart,[{productId:product,quantity:2}])
  assert.equal((await media()).live,0)
  assert.equal(sent.some(c=>c.op==='book'||c.op==='checkout'),false)
  assert.equal(new URL(page.url()).pathname,'/shop')
  if(process.env.NIWA_VOICE_VIDEO)await page.waitForTimeout(1000)
})

test('a late start is closed without accessing the microphone and hidden pages release tracks',async t=>{
  const {page,w,click,sent,state,media,start}=await fixture(t)
  await page.clock.install()
  state.holdStart=Promise.withResolvers()
  const startReq=page.waitForRequest(req=>req.url().endsWith('/voice-start'))
  await click(english.voiceCall)
  await click(english.yes)
  await startReq
  await w.locator('.niwa-morph__close').click()
  const end=page.waitForResponse(r=>r.url().endsWith('/voice-end'))
  state.holdStart.resolve()
  await end
  assert.equal((await media()).opened,0)
  await openChat(w)
  await start()
  const hidden=page.waitForResponse(r=>r.url().endsWith('/voice-end'))
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await hidden
  await page.clock.fastForward(30000)
  assert.equal((await media()).live,0)
  assert.deepEqual(sent.map(s=>s.op),['voice-start','voice-end','voice-start','voice-end'])
})

test('the cart ends a pending call and ignores late answers',async t=>{
  const {page,w,click,sent,state,media,talk,start}=await fixture(t)
  state.next.push({text:'Should I buy?',reply:'Stale answer',audio:silence()})
  state.holdTurn=Promise.withResolvers()
  await start()
  const turn=page.waitForRequest(req=>req.url().endsWith('/voice-turn'))
  await talk()
  await turn
  const end=page.waitForRequest(req=>req.url().endsWith('/voice-end'))
  await w.locator('.niwa-product-tile__open').first().click()
  await choose(w,'250 ml')
  await click(english.add)
  await end
  state.holdTurn.resolve()
  await w.getByText(english.added,{exact:true}).waitFor()
  assert.equal((await media()).live,0)
  assert.equal((await media()).played,0)
  assert.equal(await w.getByText('Stale answer').count(),0)
  assert.equal(sent.filter(c=>c.op==='checkout').length,0)
})

test('lead questions and merchant handoff never continue a voice session',async t=>{
  const {page,w,click,state,media,talk,start}=await fixture(t,{handoff:true,leadForm:{enabled:true,mode:'card',trigger:'ai_only'}})
  state.next.push({text:'Schedule a visit',reply:'Please fill in your details.',leadForm:true,audio:silence()})
  await start()
  await talk()
  await w.locator('.lead').waitFor()
  assert.equal((await media()).live,0)
  assert.equal((await media()).played,0)
  await w.locator('.lead').getByRole('button',{name:english.close}).click()
  await start()
  state.human=true
  const stopped=page.waitForResponse(r=>r.url().endsWith('/voice-end'))
  await click(english.handoff)
  await stopped
  await w.getByText(english.human).waitFor()
  assert.equal((await media()).live,0)
  assert.equal(await w.getByRole('button',{name:english.voiceCall}).count(),0)
})

test('expiry, unavailable audio and microphone denial leave text chat usable',async t=>{
  const {page,w,button,click,state,start,media}=await fixture(t)
  state.limit=2
  await start()
  await w.getByText(english.voiceEnded).waitFor()
  assert.equal((await media()).live,0)
  await page.evaluate(()=>{window.deny=true})
  await click(english.voiceCall)
  await click(english.yes)
  await w.getByText(english.voiceMicFailed).waitFor()
  assert.equal((await media()).live,0)
  await w.locator('textarea').fill('May I type?')
  await click(english.send)
  await w.getByText('Text works').waitFor()
})

test('voice heartbeat never overlaps and a revoked call releases the microphone',{timeout:10000},async t=>{
  const {page,w,start,sent,state,media}=await fixture(t)
  await page.clock.install()
  await start()
  const pings=()=>sent.filter(c=>c.op==='voice-ping')
  state.holdPing=Promise.withResolvers()
  state.pingReceived=Promise.withResolvers()
  await page.clock.fastForward(15010)
  await state.pingReceived.promise
  assert.equal(pings().length,1)
  assert.equal(pings()[0].body.session,sent[0].body.session)
  assert.deepEqual(Object.keys(pings()[0].body).sort(),['callId','session'])
  await page.clock.fastForward(15000)
  assert.equal(pings().length,1)
  const approved=page.waitForResponse(r=>r.url().endsWith('/voice-ping')&&r.ok())
  state.holdPing.resolve()
  await approved
  await page.waitForTimeout(100)
  state.revoked=true
  const ended=page.waitForResponse(r=>r.url().endsWith('/voice-end'))
  await page.clock.fastForward(15000)
  await ended
  assert.equal((await media()).live,0)
  assert.equal(sent.at(-1).body.callId,pings()[0].body.callId)
  await w.getByText(english.voiceFailed).waitFor()
  await page.clock.fastForward(45000)
  assert.equal(pings().length,2)
})
