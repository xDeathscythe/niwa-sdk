import test from 'node:test'
import assert from 'node:assert/strict'
import {directBookings} from '../direct-bookings.js'

const base='https://niwa.example',store='studio',productId='intro'
const site='https://agency.example'
const slot='2031-02-02T10:00:00.000Z'
const offer={id:productId,title:'Call',storeId:store,kind:'service',source:'native',currency:'EUR',price:0,durationMinutes:15}
const create=options=>directBookings({base,store,productId,lang:'en',locale:'en',...options})
const view={approval:{slot,offer},content:{querySelector:()=>({textContent:'Call'})}}
function locationFixture(t){
  globalThis.location=new URL(site)
  t.after(()=>delete globalThis.location)
}

test('Only the registered website can request the intended Niwa service',async t=>{
  locationFixture(t)
  let catalog
  const calls=[]
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    calls.push(url)
    assert.equal(init.credentials,'omit')
    assert.equal(init.redirect,'error')
    return Response.json(catalog)
  })
  for(const target of [undefined,'https://wrong.example/path','http://public.example','https://user:pass@host.example']){
    await assert.rejects(create({base:target}).calendar())
  }
  assert.equal(calls.length,0)
  for(const [id,url,change] of [
    [store,'https://other.example',{}], ['other',site,{}], [store,site,{storeId:'other'}],
    [store,site,{kind:'product'}], [store,site,{id:'wrong'}], [store,site,{price:-1}],
    [store,site,{durationMinutes:0}], [store,site,{source:'shopify'}]
  ]){
    catalog={store:{id,url,currency:'EUR'},products:[{...offer,...change}]}
    await assert.rejects(create().calendar())
  }
  assert.ok(calls.every(url=>url===base+'/api/stores/'+store))
})

test('A lost confirmation retains the same request, and invalid payment destinations are never offered',async t=>{
  locationFixture(t)
  const calls=[]
  const connection=create()
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,base+'/api/stores/'+store+'/book')
    calls.push(JSON.parse(init.body))
    if(calls.length===1)throw Error('Disconnected')
    if(calls.length===2)return Response.json({id:'booking',status:'confirmed'})
    return Response.json({id:'other',status:'pending_payment',checkout:{id:'trial',status:'pending',url:'https://other.example/checkout/trial',currency:'EUR',total:1200,expiresAt:'2031-02-02T10:00:00Z'}})
  })
  connection.begin(view,'test@example.invalid')
  await assert.rejects(connection.submit())
  assert.equal(connection.pending,true)
  assert.deepEqual(await connection.submit(),{status:'confirmed',slot,bookingId:'booking'})
  assert.deepEqual(calls[0],calls[1])
  assert.equal(connection.pending,false)
  connection.begin({...view,approval:{slot,offer:{...offer,price:1200}}},'test@example.invalid')
  await assert.rejects(connection.submit(),/Invalid booking checkout/)
  assert.equal(connection.pending,true)
  connection.reset()
  assert.equal(connection.pending,false)
})
