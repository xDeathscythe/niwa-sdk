import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'

const base = 'http://127.0.0.1:4571'
const root = '/api/stores/studio'
const product = {id:'web',title:'Web dizajn',description:'Dizajn stranice za kampanju.',priceLabel:'2.500 €',url:'/web-design',image:'/native-avatar.png'}
const catalog = {
  store:{id:'studio',name:'Studio'},products:[product],
  widget:{greet:'Dobar dan, ja sam Niwa.',theme:'neutral',full:true,cornerDesktop:'bl',
    agency:{bookingLabel:'Zakažite razgovor',bookingUrl:'https://cal.com/studio/info',
      topics:['Veb-sajt','Prodavnica','O oglasima','Savetovanje'],details:'Detalji',more:'Ostala pitanja'}}
}
const src = fileURLToPath(new URL('../native-visitor.js',import.meta.url))
const bundle = (await build({entryPoints:[src],bundle:true,format:'esm',minify:true,write:false})).outputFiles[0].text

test('original storefront morph, cards and native scheduler stay inside the mounted store',async t => {
  const browser = await chromium.launch({channel:process.env.NIWA_BROWSER || 'chrome'})
  t.after(()=>browser.close())
  for (const width of [1280,375]) {
    const page = await browser.newPage({viewport:{width,height:830},locale:'sr-Latn-RS'})
    page.setDefaultTimeout(10000)
    let available = true
    const issues = [], calls = []
    page.on('pageerror',e=>issues.push(e.message))
    await page.route('**/*',route=>{
      const req = route.request()
      const url = new URL(req.url())
      const path = url.pathname
      if (url.origin===base) {
        if (path==='/') return route.fulfill({contentType:'text/html',body:`<!doctype html>
          <html lang="sr"><style>body{background:linear-gradient(135deg,#d7deff,#7788fa);height:100vh}</style>
          <script type="module">
            import {mountNativeVisitor} from '/client.js'
            window.originalFetch=fetch
            window.count=0
            window.start=()=>mountNativeVisitor({base:location.origin,store:'studio',locale:'sr',
              onBookingOpen:()=>count++,onBook:()=>{window.fallback=true}})
            window.visitor=start()
          </script></html>`})
        if (path==='/client.js') return route.fulfill({contentType:'text/javascript',body:bundle})
        if (/^\/native-[\w-]+\.(?:png|svg|woff2)$/.test(path))
          return route.fulfill({path:fileURLToPath(new URL('..'+path,import.meta.url))})
        if (req.method()==='GET' && path===root) return route.fulfill(available ? {json:catalog} : {status:503,json:{error:'Unavailable'}})
        if (req.method()==='POST' && [root+'/chat',root+'/availability'].includes(path)) {
          const input = req.postDataJSON()
          calls.push(input)
          if (path===root+'/availability') return route.fulfill({json:{slots:[new Date(Date.now()+3600000).toISOString()]}})
          return route.fulfill({json:input.topic===0
            ? {reply:'Usluge dizajna',products:[product]}
            : {reply:'Odaberite termin.',products:[],booking:true}})
        }
        if (path==='/favicon.ico') return route.fulfill({status:204})
      }
      issues.push(path)
      return route.abort()
    })
    const shot = async stage => {
      if (!process.env.NIWA_SCREENSHOTS) return
      await mkdir('.data',{recursive:true})
      await page.evaluate(()=>Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished)))
      await page.screenshot({path:'.data/native-visitor-'+width+'-'+stage+'.png'})
    }
    await page.goto(base+'/?niwa_ref=ignored')
    assert.ok(await page.evaluate(()=>visitor.ready),issues.join())
    assert.ok(await page.evaluate(()=>window.fetch===window.originalFetch && !window.Niwa && !window.NiwaAI))
    const host = page.locator('.niwa-widget[data-niwa]')
    const shell = host.locator('.niwa-morph')
    const pill = host.locator('.niwa-morph__pill')
    assert.equal(await host.getAttribute('data-clarity-mask'),'true')
    const before = await shell.boundingBox()
    assert.equal(before.height,48)
    await shot('launcher')
    await pill.click()
    await page.waitForFunction(()=>document.querySelector('.niwa-morph--open'))
    const motion = await shell.evaluate(node=>getComputedStyle(node).transitionDuration)
    assert.notEqual(motion,'0s')
    await page.waitForFunction(()=>document.activeElement.classList.contains('niwa-morph__textarea'))
    await page.waitForFunction(min=>document.querySelector('.niwa-morph--open')?.getBoundingClientRect().height>min,before.height*5)
    await shot('open')
    await host.locator('[data-code="sdk-topic-0"]').click()
    await host.locator('.niwa-product-tile__open').first().waitFor()
    assert.equal(calls[0].topic,0)
    assert.deepEqual(Object.keys(calls[0]).sort(),['session','topic'])
    await shot('cards')
    await host.locator('.niwa-product-tile__open').first().click()
    await host.locator('.niwa-product-focus__action--primary').click()
    await host.locator('.niwa-scheduler__step--date').waitFor()
    assert.equal(await page.evaluate(()=>count),1)
    await host.locator('.niwa-product-focus.is-visible').waitFor({state:'hidden'})
    await shot('booking')
    await page.evaluate(()=>{visitor.destroy();window.visitor=start()})
    await page.evaluate(()=>visitor.ready)
    await pill.focus()
    await pill.press('Enter')
    const input = host.locator('textarea')
    await input.fill('Slobodni termini?')
    await input.press('Enter')
    await host.locator('.niwa-scheduler__step--date').waitFor()
    assert.equal(await page.evaluate(()=>count),2)
    assert.ok(calls.some(c=>c.message==='Slobodni termini?'))
    await page.evaluate(()=>{visitor.close();visitor.openBooking()})
    await page.locator('.niwa-scheduler__step--date').waitFor()
    assert.equal(await page.evaluate(()=>count),3)
    await page.evaluate(()=>{visitor.destroy();window.visitor=start()})
    await page.evaluate(()=>visitor.ready)
    await pill.click()
    await host.locator('[data-code="sdk-book"]').click()
    await host.locator('.niwa-scheduler__step--date').waitFor()
    assert.equal(await page.evaluate(()=>count),4)
    await page.evaluate(()=>visitor.destroy())
    assert.equal(await page.locator('.niwa-widget,.niwa-scheduler').count(),0)
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie,!!window.fallback]),[0,0,'',false])
    available = false
    assert.ok(await page.evaluate(async()=>{
      const offline=start()
      await offline.ready
      offline.openBooking()
      offline.destroy()
      return window.fallback
    }))
    assert.deepEqual(issues,[])
    await page.close()
  }
})
