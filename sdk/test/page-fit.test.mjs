import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {openChat,send} from './chat-page.mjs'
import {cup,fixture,imported,lesson} from './shop-fixture.mjs'
import {languageTag} from '../language-tag.js'

// The chat has to work on pages it knows nothing about: their language tag, writing direction and security policy.
const say=(reply,more)=>(res,body,json)=>json({reply,products:[],...more})??true

test('One unusable language tag falls back to the next one, then to English',()=>{
  assert.equal(languageTag('en_US'),'en-US')
  assert.equal(languageTag('zh_hans_cn'),'zh-Hans-CN')
  assert.equal(languageTag('sr_RS'),'sr')
  assert.equal(languageTag('sr-Cyrl-RS'),'sr-Cyrl-RS')
  assert.equal(languageTag(undefined,'',false,'English (US)','en_US.UTF-8','de-AT'),'de-AT')
  assert.equal(languageTag('{{ locale }}',null),'en')
})

test('A page with an underscore, an empty or an invalid language keeps the whole chat working',async t=>{
  for(const [attributes,price] of [['lang="en_US"','€15.00'],['lang="sr_RS"','15,00'],['lang="{{ locale }}"','15'],['','15']]){
    const site=await fixture(t,{attributes})
    const {w,send}=await site.visit()
    site.script.push(say('Here it is.',{products:[cup],actions:[{type:'add',productId:'cup',quantity:1,offer:cup}]}))
    await send('A cup')
    await w.locator('[data-niwa-panel^=receipt]').waitFor()
    assert((await w.locator('[data-niwa-panel^=receipt] p').innerText()).includes(price),attributes)
    site.script.push(say('Pick a time.',{actions:[{type:'booking',productId:'lesson',offer:lesson}]}))
    await send('A lesson')
    await w.locator('.niwa-scheduler__step--date').waitFor()
    assert.deepEqual(site.errors,[],attributes)
  }
})

test('The open chat is a named dialog with a real text field, and closing it returns to the launcher',async t=>{
  const {visit,errors}=await fixture(t)
  const {page,w}=await visit()
  const dialog=page.getByRole('dialog',{name:'Niwa AI'})
  await dialog.waitFor()
  await dialog.getByRole('textbox',{name:'Ask Niwa AI...'}).waitFor()
  assert.equal(await w.locator('.niwa-morph__pill').getAttribute('role'),null)
  await dialog.getByRole('textbox').focus()
  await page.keyboard.press('Escape')
  const launcher=page.locator('.niwa-morph__pill[role=button]')
  await launcher.waitFor()
  assert.equal(await page.getByRole('dialog').count(),0)
  assert.equal(await launcher.evaluate(el=>document.activeElement===el),true)
  assert(await launcher.getAttribute('aria-label'))
  await page.keyboard.press('Enter')
  await dialog.waitFor()
  assert.deepEqual(errors,[])
})

for(const [width,height] of [[390,844],[1440,900]])test('A right-to-left page gets a mirrored chat at '+width+' px',async t=>{
  const site=await fixture(t,{attributes:'lang="ar" dir="rtl"',viewport:{width,height},widget:{greet:'مرحبا! كيف يمكنني مساعدتك؟',placeholder:'اكتب رسالتك'},
    products:[{...cup,title:'كوب أزرق'},imported,{...lesson,title:'درس الخزف'}]})
  const {page,w,send}=await site.visit()
  const shot=async name=>{
    if(!process.env.NIWA_SCREENSHOTS)return
    mkdirSync(process.env.NIWA_SCREENSHOTS,{recursive:true})
    await page.waitForTimeout(500)
    await page.screenshot({path:join(process.env.NIWA_SCREENSHOTS,'rtl-'+name+'-'+width+'.png')})
  }
  const box=locator=>locator.evaluate(el=>{const {left,right,width}=el.getBoundingClientRect();return {left,right,width}})
  assert.equal(await w.getAttribute('dir'),'rtl')
  await shot('1-greeting')
  const offer={...cup,title:'كوب أزرق'}
  site.script.push(say('هذا الكوب متوفر الآن. The blue cup holds 250 ml.',{products:[offer],actions:[{type:'add',productId:'cup',quantity:1,offer}]}))
  await send('أريد كوبا أزرق')
  await w.locator('[data-niwa-panel^=receipt]').waitFor()
  await w.locator('.niwa-sdk-cart').waitFor()
  // The launcher grows into the panel. Measure it once it stands still.
  await page.waitForFunction(()=>{
    const {width}=document.querySelector('.niwa-morph--open').getBoundingClientRect(),still=width>300 && width===window.lastWidth
    window.lastWidth=width
    return still
  },null,{polling:100})
  const log=await box(w.locator('[role=log]')),mine=await box(w.locator('.niwa-message--user .niwa-message__bubble').first()),
    theirs=await box(w.locator('.niwa-message--bot .niwa-message__bubble').first())
  assert(mine.left-log.left<40 && log.right-mine.right>40,'the visitor writes on the left: '+JSON.stringify({log,mine}))
  assert(log.right-theirs.right<70 && theirs.left-log.left>theirs.right-log.right,'Niwa answers on the right')
  const close=await box(w.locator('.niwa-morph__close')),orb=await box(w.locator('.niwa-morph__orb')),sendButton=await box(w.locator('.niwa-morph__send'))
  assert(close.left<log.left+log.width/2 && orb.left>sendButton.left)
  await shot('2-answer')
  await w.locator('.niwa-product-tile__open').click()
  await w.locator('.niwa-product-focus__action--primary:visible').waitFor()
  await shot('3-product')
  await w.locator('.niwa-product-focus__close:visible').click()
  await w.locator('.niwa-sdk-cart').click()
  await w.locator('[data-niwa-panel=cart] .delivery .row').last().waitFor()
  await shot('4-cart')
  site.script.push(say('اختر الوقت.',{actions:[{type:'booking',productId:'lesson',offer:lesson}]}))
  await send('أريد درسا')
  await w.locator('.niwa-scheduler__step--date').waitFor()
  await shot('5-calendar')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  // No button or line leaves the open chat.
  const outside=await w.evaluate(host=>{
    const frame=host.querySelector('.niwa-morph').getBoundingClientRect(),bad=[]
    for(const el of host.querySelectorAll('button,.niwa-message__bubble,select,input')){
      const r=el.getBoundingClientRect()
      if(r.width && el.checkVisibility({visibilityProperty:true}) && (r.left<frame.left-1||r.right>frame.right+1))bad.push(el.className)
    }
    return bad
  })
  assert.deepEqual(outside,[])
  assert.deepEqual(site.errors,[])
})

// The same list is in the documentation. HUB stands for the address of Niwa.
export const policy=hub=>["default-src 'none'","script-src "+hub,"connect-src "+hub,"img-src "+hub+" data:","font-src "+hub,"media-src "+hub,"style-src 'none'","base-uri 'none'"].join('; ')
test('A site with a strict security policy needs no inline styles, inline scripts or eval',async t=>{
  const site=await fixture(t,{widget:{greet:'Hello from the studio'}})
  const shop=createServer((req,res)=>{
    res.writeHead(200,{'content-type':'text/html','content-security-policy':policy(site.base)})
    res.end('<!doctype html><html lang="en"><title>Shop</title><body><h1>Shop</h1><script defer src="'+site.base+'/embed.js" data-store="test"></script>')
  })
  await new Promise(done=>shop.listen(0,'127.0.0.1',done))
  t.after(()=>{shop.closeAllConnections();shop.close()})
  const page=await site.context.newPage(),blocked=[]
  page.setDefaultTimeout(6000)
  page.on('console',message=>{if(/content security policy/i.test(message.text()) && !message.text().includes('favicon'))blocked.push(message.text())})
  await page.goto('http://127.0.0.1:'+shop.address().port+'/')
  const w=page.locator('[data-niwa]')
  await openChat(w)
  assert.equal(await page.locator('style').count(),0)
  assert.equal(await w.locator('.niwa-morph').evaluate(el=>getComputedStyle(el).position),'fixed')
  site.script.push(say('Here it is.',{products:[cup],actions:[{type:'add',productId:'cup',quantity:1,offer:cup},{type:'cart'}]}))
  await send(w,'A cup')
  const pay=w.getByRole('button',{name:'Continue to payment'})
  await pay.waitFor()
  assert.equal(await pay.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(85, 66, 191)')
  assert.equal(await page.evaluate(()=>document.fonts.load('16px "Niwa Manrope"').then(list=>list.length>0)),true)
  site.script.push(say('Pick a time.',{actions:[{type:'booking',productId:'lesson',offer:lesson}]}))
  await send(w,'A lesson')
  await w.locator('.niwa-scheduler__step--date').waitFor()
  // Calls and dictation load their audio worker from a blob address. Only a site that wants them adds blob: to script-src.
  const worker=await page.evaluate(async()=>{
    const context=new OfflineAudioContext(1,1,16000),url=URL.createObjectURL(new Blob(['registerProcessor'],{type:'text/javascript'}))
    return context.audioWorklet.addModule(url).then(()=>'loaded',()=>'blocked')
  })
  assert.equal(worker,'blocked')
  assert.deepEqual(blocked.filter(text=>!text.includes('blob:')),[])
  assert.deepEqual(site.errors,[])
})
