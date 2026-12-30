import assert from 'node:assert/strict'
import {test} from 'node:test'
import {chromium} from 'playwright-core'
import {chatFile} from './chat-page.mjs'
import {cup} from './shop-fixture.mjs'

const base='http://127.0.0.1:5151'
for(const width of [360,1280])test('The inline store chat stays inside its target and uses the same cart at '+width,async t=>{
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER||'chrome',args:['--disable-background-networking']})
  const dir=process.env.NIWA_INLINE_VIDEO,viewport={width,height:800}
  const page=await browser.newPage({viewport,...(dir && {recordVideo:{dir,size:viewport}})})
  const errors=[],messages=[]
  t.after(async()=>{await page.context().close();await browser.close();assert.deepEqual(errors,[])})
  page.setDefaultTimeout(6500)
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url())
    if(url.origin!==base)return route.abort()
    if(url.pathname==='/')return route.fulfill({contentType:'text/html;charset=utf-8',body:
      '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><script src="/embed.js" data-store="test" data-target="#support"></script><main id="support" style="max-width:640px;margin:40px auto"></main>'})
    const file=chatFile(url.pathname)
    if(file)return route.fulfill(file)
    if(url.pathname==='/api/stores/test')return route.fulfill({json:{store:{id:'test',name:'Studio',currency:'EUR',url:base},products:[cup],
      widget:{theme:'light',center:true,handoff:true,attention:{enabled:true},placeholder:'Type here'},delivery:{pickup:true,zones:[]}}})
    if(url.pathname.endsWith('/chat')){
      messages.push(request.postDataJSON())
      return route.fulfill({json:messages.length===1?{reply:'We have cups.',products:[cup]}:{reply:'It is in your cart.',products:[]}})
    }
    if(url.pathname.endsWith('/quote'))return route.fulfill({json:{subtotal:1500,shipping:0,tax:0,total:1500,currency:'EUR'}})
    return route.fulfill({json:{cursor:0,replies:[],waiting:false,human:false}})
  })
  await page.goto(base)
  await page.evaluate(()=>window.Niwa.widget.ready.then(()=>true))
  const panel=page.locator('#support .niwa-widget--inline .niwa-shortcode')
  const field=panel.getByRole('textbox')
  await field.waitFor()
  assert.equal(await page.locator('.niwa-widget--floating,.niwa-morph__pill,.niwa-center__pill').count(),0)
  assert.equal(await field.getAttribute('aria-label'),'Type here')
  assert.equal(await panel.getAttribute('role'),'region')
  assert.equal(await panel.getByRole('log').count(),1)
  if(dir)await page.waitForTimeout(440)
  await field.pressSequentially('Do you sell cups?',{delay:dir?45:0})
  await field.press('Enter')
  await panel.getByText('We have cups.').waitFor()
  await panel.locator('.niwa-product-tile__open').first().click()
  await panel.locator('.niwa-product-focus__action--primary').click()
  await panel.getByText('Added to cart',{exact:true}).waitFor()
  await field.fill('And now?')
  await panel.locator('.niwa-morph__send').click()
  await panel.getByText('It is in your cart.').waitFor()
  assert.deepEqual(messages[1].client.cart,[{productId:cup.id,quantity:1}])
  const cart=panel.locator('.niwa-sdk-cart')
  const error=await cart.evaluate(button=>{
    const css=getComputedStyle(button)
    const expected=.75*parseFloat(css.fontSize)+button.getBoundingClientRect().height/2*(1-Math.PI/4)
    return Math.max(...[css.paddingLeft,css.paddingRight].map(px=>Math.abs(parseFloat(px)-expected)))
  })
  assert.ok(error<=.7,'cart button optical padding is off by '+error)
  await cart.click()
  await panel.getByRole('button',{name:'Continue to payment'}).waitFor()
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  if(dir)await page.waitForTimeout(700)
  await page.evaluate(()=>window.Niwa.widget.destroy())
  assert.equal(await page.locator('[data-niwa]').count(),0)
  await page.evaluate(()=>window.Niwa.mountNiwa({store:'test',base:location.origin,target:'#missing'}).ready)
  assert.equal(await page.locator('[data-niwa]').count(),0)
})
