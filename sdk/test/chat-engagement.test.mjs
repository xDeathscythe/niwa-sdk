import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixture,cup} from './shop-fixture.mjs'
import {openChat} from './chat-page.mjs'

const dir=process.env.NIWA_ENGAGEMENT_VIDEO
async function inspectPills(page,card,width,stage){
  await page.waitForFunction(()=>!document.getAnimations().some(a=>a.playState==='running' && a.effect?.getTiming().iterations!==Infinity))
  const measures=await card.locator('.actions button').evaluateAll(buttons=>buttons.map(button=>{
    const rect=button.getBoundingClientRect(),style=getComputedStyle(button)
    const expected=parseFloat(style.fontSize)+rect.height/2*(1-Math.PI/4)
    const range=document.createRange()
    range.selectNodeContents(button)
    const text=range.getBoundingClientRect()
    return {name:button.textContent,left:text.left-rect.left-expected,right:rect.right-text.right-expected,
      lines:range.getClientRects().length,clipped:button.scrollWidth>button.clientWidth}
  }))
  assert(measures.length && measures.every(m=>Math.abs(m.left)<=0.7 && Math.abs(m.right)<=0.7 && !m.clipped && m.lines===1),JSON.stringify(measures))
  if(dir)await page.screenshot({path:dir+'/'+width+'/'+stage+'.png'})
}
for(const width of [1280,360])test('Contact permission, native cart offer and a normal page change at '+width,async t=>{
  const viewport={width,height:800}
  const widget={beforeChat:{prompt:'Where should we reply?',phone:true,name:true},
    offer:{enabled:true,cart_threshold:2,minimum:25,message:'Would you like 10% off?',session_cooldown:60000}}
  const site=await fixture(t,{widget,viewport,recordVideo:dir?{dir:dir+'/'+width,size:viewport}:undefined})
  await site.context.route('**/api/stores/test/quote',route=>{
    const {items,coupon,delivery}=route.request().postDataJSON()
    const subtotal=cup.price*items[0].quantity
    const discount=coupon==='CUP10'?Math.round(subtotal/10):0
    return route.fulfill({json:{subtotal,discount,shipping:0,tax:0,total:subtotal-discount,currency:'EUR',delivery}})
  })
  let claim
  await site.context.route('**/api/stores/test/coupon',route=>{
    claim=route.request().postDataJSON()
    return route.fulfill({json:{code:'CUP10',message:'You can use this code for ten minutes.',expiresAt:new Date(Date.now()+600000).toISOString()}})
  })
  const {page,w,send}=await site.visit()
  const pause=()=>dir?page.waitForTimeout(550):Promise.resolve()
  const gate=w.locator('[data-niwa-panel=before-chat]')
  await gate.getByText('Where should we reply?').waitFor()
  await inspectPills(page,gate,width,'gate')
  assert(await w.locator('textarea').evaluate(node=>node.readOnly))
  await pause()
  await gate.getByLabel('Name').fill('Mira')
  await gate.getByLabel('Email address').fill('mira@example.org')
  await gate.getByLabel('Phone').fill('+381600000000')
  await gate.getByText('Continue').click()
  assert.equal(site.posts.length,0)
  await pause()
  await gate.getByRole('checkbox').check()
  await gate.getByText('Continue').click()
  await gate.waitFor({state:'detached'})
  assert.equal(site.posts[0][0],'capture')
  assert.equal(site.posts[0][1].phone,'+381600000000')
  assert.equal(site.posts[0][1].consent,true)
  site.script.push((res,body,json)=>json({reply:'Two cups are in your cart.',products:[],actions:[{type:'add',productId:cup.id,quantity:2,offer:cup}]})??true)
  await send('Add two cups')
  const offer=w.locator('[data-niwa-panel=offer]')
  await offer.getByText('Would you like 10% off?').waitFor()
  await inspectPills(page,offer,width,'discount')
  await pause()
  await offer.getByText('Apply').click()
  await w.getByText('CUP10',{exact:true}).waitFor()
  assert.deepEqual(claim.items,[{productId:'cup',quantity:2}])
  assert.equal(claim.mini,false)
  await pause()
  await w.locator('.niwa-sdk-cart').click()
  await w.getByPlaceholder('Promo code').waitFor()
  assert.equal(await w.getByPlaceholder('Promo code').inputValue(),'CUP10')
  await w.getByText(/€27[.,]00/).first().waitFor()
  await pause()
  await page.goto(site.base+'/other')
  await openChat(w)
  await w.getByText('Add two cups',{exact:true}).waitFor()
  assert.equal(await gate.count(),0)
  assert.equal(await w.locator('.niwa-sdk-cart').textContent(),'Cart (2)')
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(sessionStorage)),/mira@example|381600000000/)
  await send('How much?')
  await w.getByText('Fine',{exact:true}).waitFor()
  assert.equal(site.chats[1].session,site.chats[0].session)
  await pause()
  assert.deepEqual(site.errors,[])
  await site.context.close()
})

test('The product hint uses the merchant text if AI is unavailable',async t=>{
  const widget={attention:{enabled:true,objection_slayer_enabled:true,nudge_os1_enabled:true,nudge_os1_ai_enabled:true,
    nudge_timeout:0.5,nudge_sitewide_message:'Need help with {product}?'}}
  const {base,context,posts}=await fixture(t,{widget})
  const page=await context.newPage()
  page.setDefaultTimeout(5000)
  await page.goto(base+'/shop?niwa_offer=cup')
  await page.locator('.niwa-bubble-text',{hasText:'Need help with Cup?'}).waitFor()
  assert.equal(posts[0][0],'product-prompt')
  assert.equal(posts[0][1].productId,'cup')
})
