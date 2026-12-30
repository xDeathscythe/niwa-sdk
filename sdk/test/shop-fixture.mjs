import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {chatFile,openChat,send} from './chat-page.mjs'

const file=name=>fileURLToPath(new URL('../'+name,import.meta.url))
/** Bundles a page script that imports the client's own modules. */
export const bundle=async source=>(await build({stdin:{contents:source,resolveDir:file('')},bundle:true,format:'esm',write:false})).outputFiles[0].text
export const cup={id:'cup',storeId:'test',title:'Cup',description:'Glazed',price:1500,currency:'EUR',stock:3,kind:'product',source:'native',image:'',url:''}
export const imported={...cup,id:'mug',title:'Mug',source:'woo',stock:1}
export const lesson={...cup,id:'lesson',title:'Lesson',kind:'service',price:0,published:true,durationMinutes:30}

/** A shop page and its Hub on one server. `attributes` go on <html>, `products` replace the catalog. */
export async function fixture(t,{widget={},site='',attributes='lang="en"',products=[cup,imported,lesson],viewport={width:420,height:820},path='/shop',recordVideo}={}){
  const chats=[],posts=[],script=[]
  const server=createServer(async(req,res)=>{
    const {pathname}=new URL(req.url,'http://localhost')
    const json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))}
    res.setHeader('access-control-allow-origin','*')
    res.setHeader('access-control-allow-headers','content-type')
    if(req.method==='OPTIONS')return res.writeHead(204).end()
    const asset=chatFile(pathname)
    if(asset?.json)return json(asset.json)
    if(asset){res.writeHead(200,{'content-type':asset.contentType});return res.end(asset.body)}
    if(pathname==='/site.js'){res.setHeader('content-type','text/javascript');return res.end(site)}
    if(req.method==='POST'){
      let raw=''
      for await(const part of req)raw+=part
      const body=JSON.parse(raw)
      if(pathname.endsWith('/chat')){
        chats.push(body)
        return script.shift()?.(res,body,json)??(res.headersSent||res.writableEnded||json({reply:'Fine',products:[]}))
      }
      posts.push([pathname.split('/').at(-1),body])
      if(pathname.endsWith('/quote'))return json({subtotal:1500,shipping:0,tax:0,total:1500,currency:'EUR',delivery:body.delivery})
      return json({ok:true})
    }
    if(pathname==='/api/stores/test')return json({store:{id:'test',name:'Studio',currency:'EUR',url:'http://'+req.headers.host},products,widget,delivery:{pickup:true,zones:[]}})
    if(pathname.endsWith('/slots'))return json({slots:['2030-01-01T10:00:00.000Z']})
    if(pathname==='/favicon.ico')return res.writeHead(204).end()
    res.setHeader('content-type','text/html')
    res.end('<!doctype html><html '+attributes+'><title>'+pathname+'</title><body><h1>'+pathname+'</h1>'+(site?'<script type="module" src="/site.js"></script>':'<script defer src="/embed.js" data-store="test"></script>'))
  })
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  const base='http://127.0.0.1:'+server.address().port
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER||'chrome'})
  t.after(async()=>{await browser.close();server.closeAllConnections();server.close()})
  const context=await browser.newContext({viewport,recordVideo}),errors=[]
  async function visit(){
    const page=await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto(base+path)
    const w=page.locator('[data-niwa]')
    await openChat(w)
    return {page,w,send:text=>send(w,text)}
  }
  return {base,chats,posts,script,visit,errors,context}
}
