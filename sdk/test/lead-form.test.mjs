import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {createNiwa} from '../index.js'
import {chatFile,openChat,send} from './chat-page.mjs'

const base='http://127.0.0.1:4408'
const slot='2030-06-01T10:00:00.000Z'
const leadForm={enabled:true,mode:'card',trigger:'immediate',completion_text:'We received your answers.'}
async function fixture(t,widget,questions=[]) {
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER || 'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:390,height:720}})
  await page.clock.install()
  page.setDefaultTimeout(3000)
  const requests=[],errors=[]
  page.on('pageerror',e=>errors.push(e))
  const step=i=>({question:questions[i] || null,progress:{current:i,total:questions.length},completed:i===questions.length})
  const service={id:'class',kind:'service',stock:1,price:0,currency:'EUR',title:'Ceramics'}
  await page.route(base+'/**',async route=>{
    const req=route.request()
    const action=new URL(req.url()).pathname.split('/').pop()
    if(action==='')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><script defer src="/embed.js" data-store="studio"></script></html>'})
    const chat=chatFile(new URL(req.url()).pathname)
    if(chat)return route.fulfill(chat)
    const body=req.postDataJSON()
    if (body) requests.push({action,body})
    if(action==='lead-answer'){
      const i=questions.findIndex(q=>q.id===body.questionId)
      if(body.answer==='invalid')return route.fulfill({json:{...step(i),error:'Choose a longer value.'}})
      return route.fulfill({json:step(i+1)})
    }
    const routes={
      studio:{store:{name:'Studio'},widget,products:[service]}, chat:{reply:'Hello',products:[],leadForm:true},
      'lead-start':step(0), slots:{slots:[slot],members:[{id:'a',name:'Ada'},{id:'b',name:'Bella'}]},book:{id:'confirmed-id',status:'confirmed'}
    }
    return route.fulfill({json:routes[action]||{}})
  })
  await page.goto(base)
  const button=name=>page.getByRole('button',{name,exact:true}).click()
  const form=page.locator('.lead')
  const start=async()=>{
    await form.getByRole('checkbox').check()
    await form.getByRole('button',{name:'Continue'}).click()
  }
  t.after(()=>assert.deepEqual(errors,[]))
  return {page,requests,button,form,start}
}
test('lead requests require their own consent, including on the headless API',()=>{
  const api=createNiwa({base,store:'studio',analyticsConsent:true})
  for(const call of [api.leadStart,api.leadStatus,api.leadAnswer])assert.throws(()=>call({consent:false}),/consent/)
})

test('form waits for consent, preserves validation state, and forwards opaque choices and locale digits',async t=>{
  const questions=[
    {id:'title',type:'text',label:'Project',required:1},
    {id:'details',type:'textarea',label:'Notes',required:0},
    {id:'department',type:'choice_single',label:'Department',options:[{label:'販売',value:'sales_1'}],required:1},
    {id:'types',type:'choice_multi',label:'Items',options:[{label:'Čaša',value:'cup'},{label:'Krukke',value:'jar'}],required:1},
    {id:'quantity',type:'number',label:'Quantity',required:1},
    {id:'phone',type:'phone',label:'Call',required:1},
    {id:'email',type:'email',label:'Address',required:1}
  ]
  const {page,button,form,start,requests}=await fixture(t,{leadForm},questions)
  await openChat(page)
  await form.waitFor()
  await button('Continue')
  assert.equal(requests.length,0)
  await start()
  await form.getByLabel('Project').fill('invalid')
  await button('Continue')
  await form.getByText('Choose a longer value.').waitFor()
  assert.equal(await form.getByLabel('Project').inputValue(),'invalid')
  await form.getByLabel('Project').fill('Modern')
  await button('Continue')
  await button('Skip')
  await form.getByLabel('販売').check()
  await button('Continue')
  await form.getByLabel('Čaša').check()
  await form.getByLabel('Krukke').check()
  await button('Continue')
  for (const [label,answer] of [['Quantity','٢,٥'],['Call','+3800123456'],['Address','buyer@example.org']]){
    await form.getByLabel(label).fill(answer)
    await button('Continue')
  }
  await form.getByText(leadForm.completion_text).waitFor()
  assert.equal(requests[0].action,'lead-start')
  assert.ok(requests.every(r=>r.body.consent===true && r.body.locale==='en' && r.body.session===requests[0].body.session))
  assert.deepEqual(requests.slice(1).map(r=>r.body.answer),['invalid','Modern','','sales_1',['cup','jar'],'٢,٥','+3800123456','buyer@example.org'])
})

test('the agent can offer a form and booking requires separate confirmation before submitting the ID',async t=>{
  const {page,button,form,start,requests}=await fixture(t,{leadForm:{...leadForm,trigger:'ai_only',mode:'chat'}},
    [{id:'appointment',type:'appointment',required:1,label:'Workshop',appointment:{service_ids:['class'],team_member_ids:['b']}}])
  await openChat(page)
  await send(page,'Merhaba')
  await start()
  const slots=page.waitForRequest(req=>new URL(req.url()).pathname.endsWith('/slots'))
  await form.getByRole('combobox',{name:'Service'}).selectOption('class')
  assert.equal(new URL((await slots).url()).searchParams.get('memberId'),'b')
  await form.getByRole('combobox',{name:'Choose a time'}).selectOption(slot)
  assert.deepEqual(await form.locator('select').nth(1).locator('option').allTextContents(),['Bella'])
  await form.getByPlaceholder('Email address').fill('buyer@example.org')
  assert.equal(requests.length,2)
  await button('Confirm booking')
  await form.getByText(leadForm.completion_text).waitFor()
  assert.deepEqual(requests.map(r=>r.action),['chat','lead-start','book','lead-answer'])
  assert.equal(requests[2].body.leadFormSession,requests[1].body.session)
  assert.equal(requests[2].body.memberId,'b')
  assert.equal(requests[3].body.answer,'confirmed-id')
})

test('merchant prompts are local, dismissible and never transmit answers on delay',async t=>{
  const {page,button,requests,form}=await fixture(t,{
    leadForm:{...leadForm,trigger:'after_delay',trigger_delay_ms:8000},
    attention:{enabled:true,welcome_enabled:true,welcome_message:'Hello there',wakeup_enabled:true,wakeup_timeout:3,wakeup_message:'More details?'}
  })
  await page.locator('.niwa-morph__pill').waitFor()
  await page.waitForLoadState('networkidle')
  await page.clock.fastForward(1000)
  await page.getByText('Hello there').waitFor()
  await page.clock.fastForward(3000)
  await page.getByText('More details?').waitFor()
  await button('Close')
  await openChat(page)
  assert.equal(await form.count(),0)
  // The delay counts from the opened chat, as in the original.
  await page.clock.runFor(9000)
  await form.waitFor()
  assert.equal(requests.length,0)
})
