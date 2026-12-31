import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'

test('The original chat shows early text once, replaces a running answer and carries out checked actions',async t=>{
  const src=fileURLToPath(new URL('../native-visitor.js',import.meta.url))
  const bundle=(await build({entryPoints:[src],bundle:true,format:'esm',write:false})).outputFiles[0].text
  const chats=[],leads=[],script=[]
  const server=createServer(async(req,res)=>{
    const {pathname}=new URL(req.url,'http://localhost'),origin='http://'+req.headers.host
    const json=data=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(data))}
    if(pathname==='/client.js'){res.setHeader('content-type','text/javascript');return res.end(bundle)}
    if(pathname.startsWith('/native-')||pathname==='/favicon.ico')return res.writeHead(204).end()
    if(req.method==='POST'){
      let raw=''
      for await(const part of req)raw+=part
      const body=JSON.parse(raw)
      if(pathname.endsWith('/leads')){leads.push(body);return json({ok:true})}
      if(!pathname.endsWith('/chat'))return json({human:false,waiting:false,cursor:0,replies:[],slots:[]})
      chats.push(body)
      const next=script.shift()
      return typeof next==='function'?next(res,origin,json):json({reply:'Fine.',products:[]})
    }
    if(pathname==='/api/stores/studio')return json({store:{id:'studio',name:'Studio',url:origin,currency:'EUR'},widget:{on:true},products:[
      {id:'intro',storeId:'studio',title:'Intro call',description:'',kind:'service',source:'native',currency:'EUR',price:0,stock:1,durationMinutes:15,image:'',url:origin+'/'},
      {id:'mug',storeId:'studio',title:'Mug',description:'',kind:'product',source:'woo',currency:'EUR',price:900,stock:1,image:'',url:origin+'/mug'}]})
    res.setHeader('content-type','text/html')
    res.end(`<!doctype html><html lang="en"><body><script type="module">
      import {mountNativeVisitor} from '/client.js'
      window.lines=[];window.paid=0;window.stuck=false
      window.visitor=mountNativeVisitor({base:location.origin,workspaceBase:location.origin,store:'studio',serviceId:'intro',locale:'en',cart:{
        read:()=>lines.map(l=>({...l})),add:(p,quantity)=>{if(stuck)throw Error('Cart is down');lines.push({productId:p.id,quantity})},
        update:(line,quantity)=>{lines[0].quantity=quantity},remove:()=>{lines.length=0},checkout:()=>{paid++}}})
      await visitor.ready
      window.ready=true</script>`)
  })
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  const base='http://127.0.0.1:'+server.address().port
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER||'chrome'})
  t.after(async()=>{await browser.close();server.closeAllConnections();server.close()})
  const page=await browser.newPage(),errors=[]
  page.setDefaultTimeout(7000)
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(base+'/start')
  await page.waitForFunction(()=>window.ready)
  const host=page.locator('.niwa-widget'),input=host.locator('textarea')
  await host.locator('.niwa-morph__pill').click()
  const send=async text=>{await input.fill(text);await input.press('Enter')}
  const frame=(res,data)=>res.write(JSON.stringify(data)+'\n')

  let finish
  script.push((res,origin)=>{
    res.writeHead(200,{'content-type':'application/x-ndjson'})
    frame(res,{preview:{text:'We work remotely across Europe.'}})
    finish=()=>{frame(res,{done:{reply:'We work remotely across Europe. Calls take 15 minutes.',products:[]}});res.end()}
  })
  await send('Remote?')
  await host.getByText('We work remotely across Europe.',{exact:true}).waitFor()
  finish()
  await host.getByText('Calls take 15 minutes.').waitFor()
  assert.equal(await host.getByText('We work remotely').count(),1)
  assert.deepEqual(chats[0].client,{can:['site_cart','page','booking','notify'],service:'intro',cart:[]})

  let dropped=false
  script.push(res=>{
    res.writeHead(200,{'content-type':'application/x-ndjson'})
    frame(res,{preview:{text:'A long answer about something else.'}})
    res.on('close',()=>{dropped=true})
  },(res,origin,json)=>json({reply:'The short version.',products:[]}))
  await send('Tell me everything')
  await host.getByText('A long answer').waitFor()
  await send('Keep it short')
  await host.getByText('The short version.').waitFor()
  assert(dropped)
  assert.equal(await host.getByText('A long answer').count(),0)
  assert.equal(chats.at(-1).message,'Keep it short')

  script.push((res,origin,json)=>json({reply:'Added.',products:[],actions:[{type:'add',productId:'mug',quantity:2}]}))
  await send('Two mugs')
  await host.getByText('Added to cart: Mug × 2').waitFor()
  await host.locator('[data-code="sdk-checkout"]').click()
  assert.deepEqual(await page.evaluate(()=>[lines,paid]),[[{productId:'mug',quantity:2}],1])

  // A failed change is part of the answer. The question is not lost and not sent twice.
  await page.evaluate(()=>{lines=[{productId:'wc_81',quantity:1}];stuck=true})
  script.push((res,origin,json)=>json({reply:'Here you go.',products:[],actions:[{type:'add',productId:'mug',quantity:1},{type:'cart'}]}))
  const asked=chats.length
  await send('One mug')
  await host.getByText('This did not go through. Check your cart: Mug').waitFor()
  assert.equal(await host.getByText('Here you go.').count(),0)
  assert.equal(await host.locator('[data-code="sdk-checkout"]').count(),0)
  assert.equal(chats.length,asked+1)
  assert.deepEqual(chats.at(-1).client.cart,[])
  await page.evaluate(()=>{stuck=false})

  script.push((res,origin,json)=>json({reply:'Leave your email.',products:[],actions:[{type:'notify',product:'Blue mug'}]}))
  await send('Blue?')
  const form=host.locator('[data-niwa-panel=request] form')
  await form.getByRole('textbox').fill('visitor@example.org')
  await form.getByRole('checkbox').check()
  await form.getByRole('button').click()
  await form.getByText('The store has your request.').waitFor()
  assert.deepEqual(leads,[{product:'Blue mug',email:'visitor@example.org',consent:true}])

  const go=(path)=>(res,origin,json)=>json({reply:'Opening.',products:[],actions:[{type:'page',url:origin+path,title:'Prices'},{type:'page',url:'https://evil.example/',title:'Evil'}]})
  script.push(go('/prices'),go('/prices'))
  await send('Prices')
  await host.locator('[data-code="sdk-stay"]').click()
  assert.equal(await host.getByText('Evil').count(),0)
  await page.waitForTimeout(2800)
  assert.equal(page.url(),base+'/start')
  await send('Prices, go')
  await page.waitForURL(base+'/prices')
  assert.deepEqual(errors,[])
})
