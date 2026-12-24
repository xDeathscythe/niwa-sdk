import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'

const site='https://agency.example', workspace='https://niwa.example'
const store={id:'studio',url:site,currency:'EUR',name:'Studio'}
const root='/api/stores/'+store.id
const agency={bookingService:'intro',bookingLabel:'Book a call',topics:['About the studio'],more:'More',details:'Details'}
const siteData={store,products:[],widget:{on:true,theme:'neutral',label:'Site label',greet:'Site greeting',agency}}
const settings={on:true,theme:'light',label:'Ask Studio',labelColor:'#425493',placeholderColor:'#324a8b',avatar:site+'/native-avatar.png',greet:'Welcome to the studio.',handoff:true}
const service={id:'intro',storeId:store.id,title:'Call',kind:'service',source:'native',currency:'EUR',price:0,durationMinutes:15}
const message='Does the team work remotely?'
const staff='I can help with <b>that</b>.'

test('Native chat reads its registered workspace, keeps site topics and pauses staff replies when closed',async t=>{
  const src=fileURLToPath(new URL('../native-visitor.js',import.meta.url))
  const bundle=(await build({entryPoints:[src],bundle:true,format:'esm',write:false})).outputFiles[0].text
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER||'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({locale:'en-US',serviceWorkers:'block'})
  page.setDefaultTimeout(6000)
  await page.clock.install()
  const issues=[],calls=[]
  let remote,requested=false
  page.on('pageerror',error=>issues.push(error.message))
  await page.route('**/*',route=>{
    const req=route.request(),{origin,pathname}=new URL(req.url())
    if(origin===site){
      if(pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html>
        <script type="module">
          import {mountNativeVisitor} from '/client.js'
          window.start=()=>mountNativeVisitor({base:location.origin,store:'studio',locale:'en',workspaceBase:'${workspace}'})
        </script>`})
      if(pathname==='/client.js')return route.fulfill({contentType:'text/javascript',body:bundle})
      if(/^\/native-[\w-]+\.(?:png|svg|woff2)$/.test(pathname))
        return route.fulfill({path:fileURLToPath(new URL('..'+pathname,import.meta.url))})
      if(pathname==='/favicon.ico')return route.fulfill({status:204})
      if(req.method()==='GET' && pathname===root)return route.fulfill({json:siteData})
      if(req.method()==='POST' && pathname===root+'/chat'){
        calls.push({action:'topic',body:req.postDataJSON()})
        return route.fulfill({json:{reply:'Founded in 2011.',products:[]}})
      }
    }
    if(origin===workspace){
      const headers={'access-control-allow-origin':site,'access-control-allow-methods':'GET, POST','access-control-allow-headers':'content-type'}
      if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
      if(req.method()==='GET' && pathname===root)return route.fulfill({headers,json:remote})
      if(req.method()==='GET' && pathname===root+'/site-content')return route.fulfill({headers,json:{slots:[],tests:[]}})
      if(req.method()==='POST' && [root+'/chat',root+'/handoff',root+'/replies'].includes(pathname)){
        const action=pathname.split('/').pop()
        calls.push({action,body:req.postDataJSON()})
        if(action==='chat')return route.fulfill({headers,json:{reply:'Our team works remotely.',products:[]}})
        if(action==='handoff'){
          requested=true
          return route.fulfill({headers,json:{human:false,waiting:true,cursor:0,replies:[]}})
        }
        // Deliberately replay a staff message to verify the cursor across close and reopen.
        return route.fulfill({headers,json:{human:requested,waiting:false,cursor:requested?7:0,replies:requested?[{id:7,text:staff}]:[]}})
      }
    }
    issues.push(req.method()+' '+req.url())
    return route.abort()
  })
  await page.goto(site)
  const host=page.locator('.niwa-widget[data-niwa="studio"]')
  const discovery=page.locator('link[data-niwa-discovery]')
  async function mount(fields={},prefs={}){
    remote={store:{...store,marketplace:true,...fields},widget:{...settings,...prefs},products:[service]}
    await page.evaluate(async()=>{window.visitor=start();await visitor.ready})
    assert.deepEqual(issues,[])
  }
  for(const [fields,prefs] of [[{id:'other'}],[{url:'https://other.example'}],[{},{on:false}]]){
    await mount(fields,prefs)
    assert.equal(await page.locator('.niwa-widget').count(),0)
    assert.equal(await discovery.count(),0)
    await page.evaluate(()=>visitor.destroy())
  }
  assert.deepEqual(calls,[])
  await mount()
  assert.equal(await discovery.getAttribute('href'),workspace+root+'/discovery?origin='+encodeURIComponent(site))
  assert.equal(await host.getAttribute('data-niwa-theme'),settings.theme)
  assert.equal(await host.locator('.niwa-morph__label').innerText(),settings.label)
  assert.equal(await host.locator('.niwa-morph__label').evaluate(e=>getComputedStyle(e).color),'rgb(66, 84, 147)')
  assert.equal(await host.locator('.niwa-welcome__icon img').getAttribute('src'),settings.avatar)
  assert.equal(await host.evaluate(e=>e.style.getPropertyValue('--niwa-placeholder-color')),settings.placeholderColor)
  const pill=host.locator('.niwa-morph__pill')
  await pill.click()
  await host.getByText(settings.greet,{exact:true}).waitFor()
  const handoff=host.locator('[data-code="sdk-handoff"]')
  await handoff.waitFor()
  await host.locator('[data-code="sdk-topic-0"]').click()
  await host.getByText('Founded in 2011.',{exact:true}).waitFor()
  assert.equal(calls[0].action,'topic')
  assert.deepEqual(calls[0].body,{session:calls[0].body.session,topic:0})
  const input=host.locator('textarea')
  await input.fill(message)
  await input.press('Enter')
  await host.getByText('Our team works remotely.',{exact:true}).waitFor()
  const chat=calls.find(call=>call.action==='chat')
  const {session}=chat.body
  assert.ok(session)
  // The page states what it can carry out. The Hub offers the model nothing else.
  assert.deepEqual(chat.body,{message,session,requestId:chat.body.requestId,client:{can:['page','booking','notify'],service:'intro',cart:[]}})
  assert.match(chat.body.requestId,/^[0-9a-f-]{36}$/)
  await handoff.click()
  await host.getByRole('status').filter({hasText:'Waiting'}).waitFor()
  assert.deepEqual(calls.find(call=>call.action==='handoff').body,{session,after:0})
  await page.clock.fastForward(3200)
  const answer=host.locator('.niwa-message--person .niwa-message__text')
  await answer.waitFor()
  assert.equal(await answer.textContent(),staff)
  assert.deepEqual(calls.at(-1),{action:'replies',body:{session,after:0}})
  await host.locator('.niwa-morph__close').click()
  await host.locator('.niwa-morph--open').waitFor({state:'detached'})
  const closed=calls.length
  await page.clock.fastForward(9000)
  assert.equal(calls.length,closed)
  const resumed=page.waitForResponse(workspace+root+'/replies')
  await pill.click()
  await page.clock.fastForward(3200)
  await resumed
  assert.deepEqual(calls.at(-1),{action:'replies',body:{session,after:7}})
  assert.equal(await answer.count(),1)
  await page.evaluate(()=>visitor.destroy())
  const removed=calls.length
  await page.clock.fastForward(9000)
  assert.equal(calls.length,removed)
  assert.equal(await host.count(),0)
  assert.equal(await discovery.count(),0)
  await mount({marketplace:false},{handoff:false})
  await pill.click()
  await host.locator('[data-code="sdk-topic-0"]').waitFor()
  assert.equal(await handoff.count(),0)
  assert.equal(await discovery.count(),0)
  await page.evaluate(()=>visitor.destroy())
  assert.deepEqual(issues,[])
})
