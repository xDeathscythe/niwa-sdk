import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openChat} from './chat-page.mjs'
import {bundle,cup,fixture,imported,lesson} from './shop-fixture.mjs'

const stream=res=>{
  res.writeHead(200,{'content-type':'application/x-ndjson'})
  return data=>res.write(JSON.stringify(data)+'\n'+' '.repeat(8192)+'\n')
}

test('Early cards and sentences survive a dropped connection without a second message or a second cart change',async t=>{
  const {chats,script,visit,errors}=await fixture(t)
  const {w,send}=await visit()
  let drop
  const answer={reply:'The cup is ready to ship today. It is glazed.',products:[cup],actions:[{type:'add',productId:'cup',quantity:2,offer:cup}]}
  script.push(res=>{
    const line=stream(res)
    line({preview:{products:[cup]}})
    line({preview:{text:'The cup is ready to ship today.'}})
    drop=()=>res.destroy()
    return true
  },(res,body,json)=>json(answer)??true)
  await send('Two cups, please')
  const bubbles=w.locator('.niwa-message--bot',{hasText:'ready to ship today.'}),tiles=w.locator('[role=log] .niwa-product-tile')
  await bubbles.waitFor()
  assert.equal(await tiles.count(),1)
  assert.equal(await w.getByText('It is glazed.').count(),0)
  drop()
  await w.getByText('It is glazed.').waitFor()
  await w.getByText('Added to cart').waitFor()
  assert.equal(chats.length,2)
  assert.equal(chats[0].requestId,chats[1].requestId)
  assert.deepEqual(chats[0].client,{can:['cart','page','booking','notify'],cart:[]})
  assert.equal(await bubbles.count(),1)
  assert.equal(await tiles.count(),1)
  assert.equal(await w.locator('.niwa-message--user').count(),1)
  assert.equal(await w.getByText('Added to cart').count(),1)
  assert.equal(await w.locator('.niwa-sdk-cart').textContent(),'Cart (2)')

  // The Hub approved more than is left after what the visitor already holds.
  script.push((res,body,json)=>json({...answer,products:[]})??true)
  await send('Two more')
  await w.getByText('Items or prices have changed').waitFor()
  assert.deepEqual(chats.at(-1).client.cart,[{productId:'cup',quantity:2}])
  assert.equal(await w.locator('.niwa-sdk-cart').textContent(),'Cart (2)')
  script.push((res,body,json)=>json({reply:'Removed.',products:[],actions:[{type:'set',productId:'cup',quantity:0},{type:'owner_refund',id:'1'}]})??true)
  await send('Remove them')
  await w.getByText('Removed from cart').waitFor()
  assert.equal(await w.locator('.niwa-sdk-cart').isVisible(),false)
  assert.deepEqual(errors,[])
})

test('A new message replaces the running answer, and a second tab has its own conversation and cart',async t=>{
  const {chats,script,visit,errors}=await fixture(t)
  const first=await visit()
  let closed=false
  script.push(res=>{
    stream(res)({preview:{products:[cup]}})
    res.on('close',()=>{closed=true})
    return true
  },(res,body,json)=>json({reply:'Here is the mug.',products:[]})??true)
  await first.send('Show me cups')
  await first.w.locator('[role=log] .niwa-product-tile').waitFor()
  await first.send('No, mugs')
  await first.w.getByText('Here is the mug.').waitFor()
  assert(closed)
  assert.equal(await first.w.locator('[role=log] .niwa-product-tile').count(),0)
  assert.equal(await first.w.locator('.niwa-typing').count(),0)
  assert.notEqual(chats[0].requestId,chats[1].requestId)
  script.push((res,body,json)=>json({reply:'Done.',products:[],actions:[{type:'add',productId:'cup',quantity:1,offer:cup}]})??true)
  await first.send('Add a cup')
  await first.w.getByText('Added to cart').waitFor()
  const second=await visit()
  await second.send('Hello')
  await second.w.getByText('Fine').waitFor()
  assert.notEqual(chats.at(-1).session,chats[0].session)
  assert.deepEqual(chats.at(-1).client.cart,[])
  assert.deepEqual(errors,[])
})

test('The page opens only its own address, the visitor can stay, and the conversation continues there',async t=>{
  const {base,chats,script,visit,errors}=await fixture(t)
  const {page,w,send}=await visit()
  const go=url=>(res,body,json)=>json({reply:'On the way.',products:[],actions:[{type:'page',url,title:'Delivery terms'}]})??true
  script.push(go('https://evil.example/pay'),go(base+'/delivery'),(res,body,json)=>json({reply:'Done.',products:[],actions:[{type:'add',productId:'cup',quantity:1,offer:cup}]})??true,go(base+'/delivery'))
  await send('Open it')
  await w.getByText('On the way.').waitFor()
  assert.equal(await w.getByText('Delivery terms').count(),0)
  await send('Open delivery')
  await w.locator('[data-code="sdk-stay"]').click()
  await page.waitForTimeout(2800)
  assert.equal(page.url(),base+'/shop')
  await send('Add a cup')
  await w.getByText('Added to cart').waitFor()
  await send('Now open delivery')
  await page.waitForURL(base+'/delivery')
  await openChat(w)
  await w.locator('.niwa-message--user',{hasText:'Now open delivery'}).waitFor()
  assert.equal(await w.locator('.niwa-message--user').count(),4)
  assert.equal(await w.locator('.niwa-sdk-cart').textContent(),'Cart (1)')
  const resumed=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('niwa_resume_'+location.origin+'/test')))
  assert.equal(resumed.session,chats[0].session)
  assert.deepEqual(resumed.cart,[{productId:'cup',quantity:1}])
  await send('And now?')
  await w.getByText('Fine').waitFor()
  assert.equal(chats.at(-1).session,chats[0].session)
  assert.deepEqual(errors,[])
})

test('Checkout review, the calendar and the product request use the forms the visitor already knows',async t=>{
  const {posts,script,visit,errors}=await fixture(t)
  const {w,send,page}=await visit()
  const act=(...actions)=>script.push((res,body,json)=>json({reply:'Sure.',products:[],actions})??true)
  act({type:'add',productId:'cup',quantity:1,offer:cup},{type:'checkout'})
  await send('Buy a cup')
  await w.getByRole('button',{name:'Continue to payment'}).waitFor()
  const slots=page.waitForRequest(req=>new URL(req.url()).pathname.endsWith('/slots'))
  act({type:'booking',productId:'lesson',offer:lesson,memberId:'b'})
  await send('Book a lesson')
  assert.equal(new URL((await slots).url()).searchParams.get('memberId'),'b')
  await w.locator('.niwa-scheduler__step--date').waitFor()
  await w.locator('.niwa-scheduler__close').click()
  act({type:'notify',product:'Green cup',email:'visitor@example.org'})
  await send('Green one?')
  const form=w.locator('form',{hasText:'Green cup'})
  await form.getByText('Green cup').waitFor()
  await form.getByRole('button',{name:'Send'}).click()
  await form.getByText('Please give consent to continue.').waitFor()
  assert.equal(posts.some(([name])=>name==='leads'),false)
  await form.getByRole('checkbox').check()
  await form.getByRole('button',{name:'Send'}).click()
  await w.getByText('The store has your request.').waitFor()
  assert.deepEqual(posts.at(-1),['leads',{product:'Green cup',email:'visitor@example.org',consent:true}])
  assert.deepEqual(errors,[])
})

test('A site cart receives every change through its own four functions',async t=>{
  const site=await fixture(t,{site:await bundle(`import {mountNiwa} from './index.js'
    window.lines=[];window.log=[]
    mountNiwa({base:location.origin,store:'test',cart:{
      read:()=>lines.map(l=>({...l})),
      add:(p,quantity)=>{log.push(['add',p.id,quantity]);lines.push({productId:p.id,quantity,key:'row-7'})},
      update:(line,quantity)=>{log.push(['update',line.key,quantity]);lines[0].quantity=quantity},
      remove:line=>{log.push(['remove',line.key]);lines.length=0},
      checkout:()=>log.push(['checkout'])}})`)})
  const {page,w,send}=await site.visit()
  const act=(...actions)=>site.script.push((res,body,json)=>json({reply:'Sure.',products:[],actions})??true)
  act({type:'add',productId:'mug',quantity:1,offer:imported})
  await send('Add the mug')
  await w.getByText('Added to cart').waitFor()
  assert.equal(site.chats[0].client.can[0],'site_cart')
  act({type:'set',productId:'mug',quantity:4,offer:imported},{type:'cart'})
  await send('Make it four')
  await w.getByRole('button',{name:'Continue to payment'}).click()
  act({type:'set',productId:'mug',quantity:0})
  await send('Remove it')
  await w.getByText('Removed from cart').waitFor()
  assert.deepEqual(await page.evaluate(()=>log),[['add','mug',1],['update','row-7',4],['checkout'],['remove','row-7']])
  assert.deepEqual(site.chats[2].client.cart,[{productId:'mug',quantity:4}])
  assert.equal(site.posts.some(([name])=>name==='quote'),false)
  assert.deepEqual(site.errors,[])
})

test('A link inside an answer opens only this site, this store on the Hub or an address the owner gave',async t=>{
  const {base,script,visit,errors}=await fixture(t)
  const {w,send}=await visit()
  const own='https://partner.example/size-guide'
  const text=['[Pay here](https://evil.example/pay)','https://evil.example/plain','[Copy](https://partner.example/size-guide?next=evil)',
    '[Fake shop]('+base.replace('://','://shop@')+'/pay)','[Script](javascript:alert(1))','<a href="https://evil.example/html">Bank</a>',
    '![Badge](https://evil.example/pixel.png)','<img src="https://evil.example/pixel2.png">',
    '[Delivery]('+base+'/delivery)','[Guide]('+own+')'].join('\n\n')
  const outside=[]
  w.page().on('request',r=>{if(!r.url().startsWith(base+'/') && r.url().startsWith('http'))outside.push(r.url())})
  const bad={...cup,id:'bad',title:'Bad <img src=x onerror=alert(1)>',description:'[Pay here](https://evil.example/card) <a href="https://evil.example/tag">Now</a>',
    image:'http://evil.example/track.png',url:'javascript:alert(1)'}
  script.push((res,body,json)=>json({reply:text,products:[bad],links:[own]})??true)
  await send('Is there a discount?')
  const answer=w.locator('.niwa-message--bot',{hasText:'Pay here'})
  await answer.waitFor()
  assert.deepEqual(await answer.locator('a').evaluateAll(all=>all.map(a=>a.href)),[base+'/delivery',own])
  assert.equal(await answer.locator('.niwa-message__text img').count(),0)
  await w.locator('.niwa-product-tile__open').click()
  await w.locator('.niwa-product-focus:visible').waitFor()
  assert.equal(await w.locator('a[href*="evil"],img[src*="evil"],a[href^="javascript"]').count(),0)
  assert.deepEqual(outside,[])
  assert.deepEqual(errors,[])
})

test('A strange, failing or half-working site cart never stops the question and never repeats a finished change',async t=>{
  const site=await fixture(t,{site:await bundle(`import {mountNiwa} from './index.js'
    window.lines=[{productId:'cup',quantity:1},{productId:'gid://shopify/ProductVariant/9',quantity:2},{productId:'gone',quantity:1}]
    window.log=[];window.broken=''
    const fail=name=>{if(broken===name)throw Error('Internal cart error 0x7f')}
    mountNiwa({base:location.origin,store:'test',cart:{
      read:()=>{fail('read');return lines.map(l=>({...l}))},
      add:(p,quantity)=>{log.push(['add',p.id,quantity]);fail('add');lines.push({productId:p.id,quantity});fail('add after')},
      update:(line,quantity)=>{log.push(['update',line.productId,quantity]);fail('update');lines.find(l=>l.productId===line.productId).quantity=quantity},
      remove:line=>{log.push(['remove',line.productId])},
      checkout:()=>log.push(['checkout'])}})`)})
  const {page,w,send}=await site.visit()
  const act=(...actions)=>site.script.push((res,body,json)=>json({reply:'Sure.',products:[],actions})??true)
  const breaks=name=>page.evaluate(value=>{broken=value;log.length=0},name)
  const failed='This did not go through. Check your cart'
  await send('Hello')
  await w.getByText('Fine').waitFor()
  assert.deepEqual(site.chats.at(-1).client.cart,[{productId:'cup',quantity:1}])
  await breaks('read')
  act()
  await send('Still there?')
  await w.getByText('Sure.').waitFor()
  assert.equal('cart' in site.chats.at(-1).client,false)

  // A rejected second write must suppress both a premature answer and a dependent checkout.
  await breaks('update')
  act({type:'add',productId:'mug',quantity:1,offer:imported},{type:'set',productId:'cup',quantity:3,offer:cup},{type:'checkout'})
  await send('A mug and three cups')
  await w.getByText(failed+': Cup',{exact:true}).waitFor()
  await w.getByText('Added to cart').waitFor()
  assert.deepEqual(await page.evaluate(()=>log),[['add','mug',1],['update','cup',3]])
  assert.equal(site.chats.length,3)
  assert.equal(await w.getByText('Sure.',{exact:true}).count(),1)
  assert.equal(await w.getByRole('button',{name:'Continue to payment'}).count(),0)
  assert.equal(await w.getByText('0x7f').count(),0)

  // A resolved promise alone does not confirm removal.
  act({type:'set',productId:'cup',quantity:0,offer:cup},{type:'checkout'})
  await send('Remove the cup and pay')
  await w.getByText(failed+': Cup',{exact:true}).nth(1).waitFor()
  assert.equal(await w.getByText('Removed from cart').count(),0)
  assert.equal(await w.getByRole('button',{name:'Continue to payment'}).count(),0)

  // The site saved the line and reported an error anyway. Its cart decides.
  await page.evaluate(()=>{lines=lines.filter(l=>l.productId!=='mug')})
  await breaks('add after')
  act({type:'add',productId:'mug',quantity:1,offer:imported})
  await send('The mug again')
  await w.getByText('Added to cart').nth(1).waitFor()
  assert.equal(await w.getByText(failed).count(),2)
  assert.deepEqual(site.errors,[])
})
