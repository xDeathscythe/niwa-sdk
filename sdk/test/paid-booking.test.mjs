import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {labels} from '../labels.js'
import {chatFile,openChat} from './chat-page.mjs'

const base = 'http://127.0.0.1:4408'
const slot = '2030-06-01T10:00:00.000Z'
const service = {id:'wheel',storeId:'studio',source:'native',durationMinutes:60,kind:'service',stock:1,price:3250,currency:'EUR',title:'Wheel workshop'}
const review = base+'/checkout/order-1'
const copy = labels.en
const contact = 'buyer@example.org'

async function fixture(t,lead=false) {
  const browser = await chromium.launch({channel:process.env.NIWA_BROWSER || 'chrome'})
  t.after(() => browser.close())
  const page = await browser.newPage({viewport:lead ? {width:390,height:760} : {width:1000,height:800}})
  await page.clock.install({time:new Date('2030-04-01T08:00:00Z')})
  page.setDefaultTimeout(5000)
  const held = {id:'book-1',status:'pending_payment',checkout:{
    id:'order-1',url:review,status:'pending',expiresAt:'2030-04-01T08:20:00Z',currency:'EUR',total:3250
  }}
  const requests = [], errors = []
  const widget = page.locator('[data-niwa]')
  const button = name => widget.getByRole('button',{name,exact:true}).click()
  const state = {response:held}
  const posts = action => requests.filter(req => req.action === action).map(req => req.body)
  page.on('pageerror',e=>errors.push(e))
  t.after(() => assert.deepEqual(errors,[]))
  await page.context().route('**/*',async route => {
    const req = route.request(), url = new URL(req.url())
    if(url.origin !== base) return route.abort()
    const action = url.pathname.split('/').pop()
    if (!action) return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><script defer src="/embed.js" data-store="studio" data-analytics-consent="'+lead+'"></script></html>'})
    const chat = chatFile(url.pathname)
    if (chat) return route.fulfill(chat)
    if (req.url().split('?')[0] === review) return route.fulfill({contentType:'text/html',body:'Local review'})
    const body = req.postDataJSON()
    if (body) requests.push({action,body})
    if (action === 'book' && state.changed && posts('book').length === 1)
      return route.fulfill({status:409,json:{error:'Review the current price.'}})
    if (action === 'lead-answer' && posts('lead-answer').length === 1)
      return route.fulfill({status:503,json:{error:'Retry the answer.'}})
    const leadForm = {enabled:lead,mode:'chat',trigger:'immediate'}
    const question = {id:'booking',type:'appointment',label:'At the studio',required:0,appointment:{service_ids:['wheel']}}
    const routes = {
      studio:{store:{id:'studio',name:'Studio',url:base,currency:'EUR'},widget:{leadForm},products:[service]},slots:{slots:[slot]},wheel:state.changed,
      'lead-start':{question}, 'lead-answer':{completed:true}, visit:{visitId:'v1'}, book:state.response
    }
    return route.fulfill({json:routes[action] || {}})
  })
  await page.goto(base+'/?niwa_ref=ref'+(lead ? '' : '&product=wheel&slot='+slot+'&expectedTotal=1'))
  await button(lead ? copy.yes : copy.no)
  await openChat(widget)
  const details = async () => {
    await widget.locator('.niwa-scheduler input[type=email]').fill(contact)
    for (const box of await widget.locator('.niwa-scheduler input[type=checkbox][required]').all()) await box.check()
  }
  if (lead) {
    await widget.getByRole('checkbox').check()
    await button(copy.continue)
    await widget.getByLabel(copy.service).selectOption(service.id)
    await widget.getByLabel(copy.choose).selectOption(slot)
    await widget.getByLabel(copy.email).fill(contact)
    assert.equal(await widget.getByLabel(copy.choose).inputValue(),slot)
  } else await details()
  assert.equal(posts('book').length,0)
  const capture = async name => {
    if (!process.env.NIWA_SCREENSHOTS) return
    await mkdir('.data',{recursive:true})
    await widget.screenshot({path:'.data/booking-'+name+'.png'})
  }
  const check = async (label=copy.checkPayment) => {
    const answered = page.waitForResponse(r=>r.url().endsWith('/book'))
    await button(label)
    await answered
    await page.waitForTimeout(100)
  }
  const reopen = async () => {
    await widget.locator('.niwa-morph__close').click()
    await openChat(widget)
  }
  return {details,reopen,page,button,widget,posts,held,state,check,capture}
}

test('a deep link holds the catalog price and reuses one booking through checkout in a new tab',async t=>{
  const {page,button,widget,posts,held,state,check,capture,details,reopen} = await fixture(t)
  await button(copy.holdTime)
  const link = widget.getByRole('link',{name:copy.checkout})
  await link.waitFor()
  await capture('pending')
  const [sent] = posts('book')
  assert.deepEqual(sent,{productId:service.id,slot,email:contact,requestId:sent.requestId,expectedTotal:service.price,bookingSession:sent.bookingSession})
  assert.ok(sent.bookingSession)
  assert.equal(posts('visit').length,0)
  assert.equal(await widget.getByText(copy.booked).count(),0)
  const pop = page.waitForEvent('popup')
  await link.click()
  const opened = await pop
  assert.equal(opened.url(),review+'?lang=en')
  assert.equal(await opened.evaluate(()=>window.opener),null)
  await opened.close()
  await reopen()
  await link.waitFor()
  await capture('reopened')
  assert.equal(posts('book').length,1)
  held.checkout.status = 'approved'
  await check()
  assert.equal(await widget.getByText(copy.booked).count(),0)
  state.response = {id:held.id,status:'confirmed'}
  await check()
  await widget.getByText(copy.booked).waitFor()
  assert.deepEqual(posts('book'),[sent,sent,sent])
})

test('invalid review URLs stay hidden, expired and cancelled holds require a new choice',async t=>{
  const {page,button,widget,posts,held,state,check,capture,details,reopen} = await fixture(t)
  held.checkout.url = 'https://other.example/checkout/order-1'
  await button(copy.holdTime)
  await widget.getByText(copy.paymentUnknown).waitFor()
  const link = widget.getByRole('link')
  assert.equal(await link.count(),0)
  held.checkout.url = base+'/checkout/other-order'
  await check(copy.retry)
  assert.equal(await link.count(),0)
  held.checkout.url = review
  await check(copy.retry)
  await link.waitFor()
  await page.clock.fastForward(21*60000)
  assert.equal(await link.count(),0)
  state.response = {id:held.id,status:'expired'}
  await check()
  await widget.getByText(copy.holdExpired).waitFor()
  assert.equal(await widget.locator('.niwa-scheduler input[type=email]').count(),0)
  await capture('expired')
  assert.equal(new Set(posts('book').map(b=>b.requestId)).size,1)
  await widget.locator('.niwa-scheduler__day--available').first().click()
  await widget.locator('.niwa-scheduler__slot').first().click()
  await details()
  state.response = {id:'book-2',status:'cancelled'}
  await button(copy.holdTime)
  await widget.getByText(copy.bookingCancelled).waitFor()
  assert.equal(new Set(posts('book').map(b=>b.requestId)).size,2)
  assert.equal(await widget.getByText(copy.booked).count(),0)
})

test('a paid lead answer waits for confirmation and retries only the answer',async t=>{
  const {button,widget,posts,held,state,check,capture,reopen} = await fixture(t,true)
  await button(copy.holdTime)
  await widget.getByRole('link',{name:copy.checkout}).waitFor()
  await capture('lead')
  assert.equal(await widget.locator('.lead').getByRole('button',{name:copy.book}).count(),0)
  assert.equal(await widget.getByRole('button',{name:copy.skip}).count(),0)
  const [sent] = posts('book')
  const {session} = posts('lead-start')[0]
  assert.deepEqual(sent,{productId:service.id,slot,email:contact,requestId:sent.requestId,visitId:'v1',
    expectedTotal:service.price,session,analyticsConsent:true,leadFormSession:session})
  await reopen()
  await widget.locator('[data-code="sdk-contact"]').first().click()
  await check()
  assert.equal(posts('lead-answer').length,0)
  state.response = {id:held.id,status:'confirmed'}
  await check()
  await widget.getByText('Retry the answer.').waitFor()
  assert.equal(await widget.getByRole('button',{name:copy.skip}).count(),0)
  await button(copy.continue)
  await widget.getByText('The team received your answers.').waitFor()
  assert.deepEqual(posts('book'),[sent,sent,sent])
  assert.deepEqual(posts('lead-answer').map(r=>r.answer),[held.id,held.id])
})

test('a stale price requires a new choice before requesting the updated amount',async t=>{
  const {button,widget,posts,held,state} = await fixture(t,true)
  state.changed = {...service,price:4100}
  await button(copy.holdTime)
  await widget.getByText('Review the current price.').waitFor()
  await widget.getByRole('option',{name:'Wheel workshop · €41.00'}).waitFor({state:'attached'})
  assert.equal(await widget.getByLabel(copy.choose).inputValue(),'')
  assert.equal(posts('book').length,1)
  await widget.getByLabel(copy.choose).selectOption(slot)
  held.checkout.total = state.changed.price
  await button(copy.holdTime)
  await widget.getByRole('link',{name:copy.checkout}).waitFor()
  assert.deepEqual(posts('book').map(q=>q.expectedTotal),[3250,4100])
  assert.notEqual(posts('book')[0].requestId,posts('book')[1].requestId)
  assert.equal(posts('lead-answer').length,0)
})
