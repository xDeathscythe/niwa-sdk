// Checks an installed kit site from outside, the same way for every platform, against a stand-in for Sanity:
// caching, the publish webhook, preview, the contact form, future articles, the password, and every page
// and file compared with the recorded reference in reference.json.
//   node client/cli.js create ../lab --framework next && (cd ../lab && npm install)
//   node client/test/kit/live.mjs ../lab            builds with "npm run build", starts with "npm start"
//   node client/test/kit/live.mjs ../lab --built    skips the build
//   node client/test/kit/live.mjs ../lab --record   writes the reference (only after reading the differences)
import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {createHmac} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {request} from 'node:http'
import {dirname,join,resolve} from 'node:path'
import {lookAt} from './look.mjs'
import {sanityServer,token} from './sanity-server.mjs'

const site=resolve(process.argv[2]??'')
const option=name=>process.argv.includes('--'+name)
const port=Number(process.env.KIT_PORT||4411),origin='http://localhost:'+port,secret='webhook-secret-for-tests'
const sanity=await sanityServer(site)
const env={...process.env,SANITY_PROJECT_ID:'testproj',SANITY_DATASET:'production',SANITY_API_HOST:sanity.host,
  SANITY_READ_TOKEN:token,SANITY_WRITE_TOKEN:token,SANITY_WEBHOOK_SECRET:secret,SITE_URL:origin,NIWA_STORE:'demo',NIWA_BASE:sanity.host,PORT:String(port),HOST:'localhost',
  NEXT_TELEMETRY_DISABLED:'1',ASTRO_TELEMETRY_DISABLED:'1'}
// A site starts the way its owner starts it. Nothing here tells it that it is in production.
delete env.NODE_ENV
// npm itself, without a shell.
const npm=[process.env.npm_execpath||join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')]
const find=id=>sanity.docs.find(d=>d._id===id)
let server
const stop=()=>{if(server?.pid)process.platform==='win32'?spawnSync('taskkill',['/F','/T','/PID',String(server.pid)]):server.kill();server=null}
async function start(extra={}){
  server=spawn(process.execPath,[...npm,'start'],{cwd:site,env:{...env,...extra},stdio:['ignore','ignore','inherit']})
  for(let i=0;i<60;i++){if(await fetch(origin+'/robots.txt').then(()=>true,()=>false))return;await new Promise(r=>setTimeout(r,250))}
  throw Error('The site did not start')
}
const get=(path,headers={})=>fetch(origin+path,{redirect:'manual',headers,signal:AbortSignal.timeout(15000)})
const html=async(path,headers)=>(await get(path,headers)).text()
// Signed the way Sanity does it. Written here, because not every platform has a package for it.
const encodeSignatureHeader=(body,time,key)=>'t='+time+',v1='+createHmac('sha256',key).update(time+'.'+body).digest('base64url')
const publish=async(good=true)=>{
  const body=JSON.stringify({_type:'page'})
  return fetch(origin+'/api/revalidate',{method:'POST',body,headers:{'content-type':'application/json','sanity-webhook-signature':encodeSignatureHeader(body,Date.now(),good?secret:'wrong')}})
}
const recorded=join(import.meta.dirname,'reference.json')
async function compare(){
  const inventory=['/','/it',...sanity.docs.filter(d=>d.path&&d.path!=='/'&&d.path!=='/it'&&!d._id.startsWith('drafts.')).map(d=>d.path),'/missing','/it/missing']
  const pages={},files={},routes={}
  for(const path of inventory)pages[path]=lookAt(await html(encodeURI(path)),origin)
  for(const path of [...inventory.map(p=>(p==='/'?'/index':p)+'.md'),'/sitemap.xml','/robots.txt','/llms.txt','/it/llms.txt','/feed.xml','/it/feed.xml'])
    files[path]=(await html(encodeURI(path))).replaceAll(origin,'{origin}').replaceAll(encodeURIComponent(origin),'{origin}')
  const md={accept:'text/markdown'},it={'accept-language':'it-IT,it;q=0.9'}
  for(const [path,headers={}] of [['/'],['/',it],['/',{...it,'sec-fetch-site':'same-origin'}],['/about',it],['/en/about?x=1'],['/about/'],['/blog'],['/about',md],['/about',{accept:'text/html,text/markdown;q=0.5'}],['/missing'],['/missing',md],['/missing.md'],['/favicon.ico'],['/wp-login.php'],['/%E0%A4%A'],['/api/none'],['/sitemap.xml'],['/robots.txt'],['/llms.txt'],['/feed.xml'],['/de/llms.txt'],['/seed/pond.png'],['/icon.svg']]){
    const answer=await get(path,headers),head=name=>answer.headers.get(name)
    const to=head('location')&&new URL(head('location'),origin)
    routes[path+' '+JSON.stringify(headers)]={status:path==='/about/'&&answer.status===301?308:answer.status,location:to&&to.pathname+to.search,
      ...(answer.status===200&&{type:head('content-type')?.replace(/;\s*/,';').replace(/^text\/html.*/i,'text/html').toLowerCase()}),
      ...(answer.status<400&&!to&&!/^image/.test(head('content-type'))&&{sniff:head('x-content-type-options'),frame:head('x-frame-options')}),
      ...(head('content-type')?.startsWith('text/markdown')&&{vary:/accept/i.test(head('vary')??''),language:head('content-language'),link:head('link')?.replaceAll(origin,'{origin}')})}
  }
  const now=JSON.parse(JSON.stringify({pages,files,routes}).replaceAll(sanity.host,'{niwa}'))
  if(option('record')){writeFileSync(recorded,JSON.stringify(now,null,1)+'\n');return}
  const reference=JSON.parse(readFileSync(recorded)),wrong=[],counts={}
  // A platform names what it cannot do in kit.json, with the reason: {"exceptions":{"pages > /missing":"why"}}.
  const allowed=Object.keys(JSON.parse(readFileSync(join(site,'kit.json'))).exceptions??{})
  const differ=(a,b,place)=>{
    if(allowed.some(name=>place===' > '+name))return
    // Eight per page are enough to find the cause.
    const group=place.split(' > ').slice(0,3).join(' > ')
    if((counts[group]??=0)>=8)return
    if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const key of new Set([...Object.keys(a),...Object.keys(b)]))differ(a[key],b[key],place+' > '+key);return}
    if(a===b)return
    let at=0
    if(typeof a==='string'&&typeof b==='string'){while(a[at]===b[at])at++;at=Math.max(0,at-40)}
    const show=v=>typeof v==='string'?JSON.stringify(v.slice(at,at+160)):JSON.stringify(v)
    counts[group]++
    wrong.push(place+'\n   reference '+show(a)+'\n   this site '+show(b))
  }
  differ(reference,now,'')
  if(wrong.length)throw Error(wrong.length+' differences\n'+wrong.join('\n'))
}
const failed=[]
const step=async(name,run)=>{try{await run();console.log('ok  '+name)}catch(error){failed.push(name);console.log('NO  '+name+'\n    '+error.message)}}

try{
  if(!option('built')){
    // Not spawnSync: the build reads content from the stand-in in this process.
    const build=spawn(process.execPath,[...npm,'run','build'],{cwd:site,env})
    let output=''
    for(const stream of [build.stdout,build.stderr])stream.on('data',part=>output+=part)
    if(await new Promise(done=>build.on('close',done)))throw Error(output)
  }
  await start()
  await step('every page and file is the same as the reference',compare)
  await step('styles and scripts of a page load',async()=>{
    const page=await html('/'),own=[...page.matchAll(/<(link|script)\b[^>]*>/g)].map(([tag,name])=>[name,tag])
    const styles=own.filter(([name,tag])=>name==='link'&&/rel="?stylesheet/.test(tag)).map(([,tag])=>tag.match(/href="([^"]+)"/)[1])
    const scripts=own.filter(([name])=>name==='script').map(([,tag])=>tag.match(/src="(\.{0,2}\/[^/"][^"]*)"/)?.[1]).filter(Boolean)
    let css=[...page.matchAll(/<style\b[^>]*>([^<]*)/g)].map(m=>m[1]).join('')
    for(const path of [...styles,...scripts]){
      const answer=await get(new URL(path.replaceAll('&amp;','&'),origin).href.slice(origin.length))
      assert.equal(answer.status,200,path)
      assert.match(answer.headers.get('content-type'),styles.includes(path)?/css/:/javascript/,path)
      if(styles.includes(path))css+=await answer.text()
    }
    assert.match(css,/--color-paper/)
  })
  await step('a page is read from Sanity once',async()=>{
    assert.match(await html('/about'),/Five people and one van/)
    const before=sanity.log.length
    assert.match(await html('/about'),/Five people and one van/)
    assert.equal(sanity.log.length,before)
  })
  await step('images come from the Sanity CDN in several sizes',async()=>assert.match(await html('/about'),/srcset="https:\/\/cdn\.sanity\.io[^"]+ 400w/i))
  await step('a wrong signature clears nothing',async()=>{
    find('about').sections[0].heading='Six people and two vans'
    assert.equal((await publish(false)).status,401)
    assert.doesNotMatch(await html('/about'),/Six people/)
  })
  await step('a publish shows at once, in HTML and Markdown',async()=>{
    assert.equal((await publish()).status,200)
    assert.match(await html('/about'),/Six people and two vans/)
    assert.match(await html('/about.md'),/Six people and two vans/)
  })
  await step('a new page, a moved page and a deleted page',async()=>{
    sanity.docs.push({...structuredClone(find('about')),_id:'team',path:'/team',title:'Team'},{_id:'r2',_type:'redirect',from:'/about',to:'/team',permanent:true},
      {_id:'r3',_type:'redirect',from:'/old/Kontakt.html',to:'/contact',permanent:true})
    find('about').path='/gone-soon'
    await publish()
    assert.equal((await get('/team')).status,200)
    const moved=await get('/about')
    assert.equal(moved.status,308)
    assert.equal(new URL(moved.headers.get('location'),origin).pathname,'/team')
    assert.equal(new URL((await get('/old/Kontakt.html')).headers.get('location'),origin).pathname,'/contact')
    for(const path of ['/favicon.ico','/wp-login.php','/a/b/c.zip','/missing','/it/missing','/%E0%A4%A','/api/none'])assert.equal((await get(path)).status,path==='/%E0%A4%A'?400:404,path)
    assert.match(await html('/sitemap.xml'),/\/team</)
    assert.match(await html('/'),/href="\/gone-soon"/)
    sanity.docs.splice(sanity.docs.indexOf(find('team')),1)
    await publish()
    assert.equal((await get('/team')).status,404)
  })
  await step('no address leads to another site',async()=>{
    // fetch would tidy these addresses, so they go out as written.
    const raw=path=>new Promise((done,fail)=>request({host:'localhost',port,path},answer=>{answer.resume();done(answer)}).on('error',fail).end())
    for(const path of ['/en//evil.example/x','/en///evil.example/x/','/en/\\evil.example/x','//evil.example/x','//evil.example/x/','//evil.example/','/\\evil.example/x/','/%2F%2Fevil.example/x/','/en/%2F%2Fevil.example/x','/en/%5Cevil.example/x']){
      const {statusCode,headers}=await raw(path)
      assert.ok(statusCode<500,path+' answers '+statusCode)
      if(headers.location)assert.equal(new URL(headers.location,origin+'/').host,'localhost:'+port,path+' leads to '+headers.location)
    }
  })
  await step('an article with a future date stays private',async()=>{
    find('raised-beds').publishedAt=new Date(Date.now()+864e5).toISOString()
    await publish()
    assert.equal((await get('/journal/raised-beds')).status,404)
    for(const path of ['/journal','/','/sitemap.xml','/feed.xml','/llms.txt'])assert.doesNotMatch(await html(path),/raised-beds/,path)
  })
  await step('only an editor with a secret from Sanity sees drafts',async()=>{
    sanity.docs.push({...structuredClone(find('contact')),_id:'drafts.contact',title:'Unpublished title'},
      {_id:'drafts.secret',_type:'sanity.previewUrlSecret',secret:'editor-secret',studioUrl:'http://localhost:3333',_updatedAt:new Date().toISOString()})
    assert.equal((await get('/api/draft/enable?sanity-preview-secret=guess&sanity-preview-pathname=/contact')).status,401)
    const opened=await get('/api/draft/enable?sanity-preview-secret=editor-secret&sanity-preview-pathname=/contact')
    assert.equal(opened.status,307)
    const cookie=opened.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ')
    const title=async headers=>/<title>([^<]*)/.exec(await html('/contact',headers))[1].replace(/[\u200b-\u200d\u2060-\u2064\ufeff]/g,'')
    assert.match(await title({cookie}),/Unpublished title/)
    assert.doesNotMatch(await title(),/Unpublished/)
    assert.doesNotMatch(await title({cookie:'site-preview=1; __prerender_bypass=1'}),/Unpublished/)
  })
  await step('a message is saved where the public cannot read it',async()=>{
    const send=(fields,headers={})=>{
      const body=new FormData()
      for(const [k,v] of Object.entries({name:'Ana',email:'ana@example.com',message:'A garden of six metres',page:'/contact',language:'en',...fields}))body.set(k,v)
      return fetch(origin+'/api/contact',{method:'POST',body,redirect:'manual',headers:{origin,...headers}})
    }
    const messages=()=>sanity.docs.filter(d=>d._type==='submission')
    const plain=await send({})
    assert.equal(plain.status,303)
    assert.equal(plain.headers.get('location'),'/contact#formSent')
    assert.match(messages()[0]._id,/^submission\./)
    assert.equal((await send({website:'http://spam.example'},{accept:'application/json'})).status,200)
    assert.equal((await send({took:'300'},{accept:'application/json'})).status,200)
    assert.equal((await send({},{origin:'https://evil.example'})).status,403)
    assert.equal(messages().length,1)
    // The longest allowed message in a script that needs nine bytes for a letter in a plain form.
    const long='私'.repeat(5000)
    const full=await fetch(origin+'/api/contact',{method:'POST',redirect:'manual',headers:{origin},body:new URLSearchParams({name:'Ana',email:'ana@example.com',message:long,page:'/it/contatti',language:'it'})})
    assert.equal(full.headers.get('location'),'/it/contatti#formSent')
    assert.equal(messages()[1].message,long)
    let last
    for(let i=0;i<6;i++)last=await send({},{accept:'application/json'})
    assert.equal(last.status,429)
  })
  stop()
  await start({SITE_PASSWORD:'client:open sesame',SANITY_WRITE_TOKEN:'',RESEND_API_KEY:''})
  await step('a message that nobody receives does not look sent',async()=>{
    const body=new FormData()
    for(const [k,v] of Object.entries({name:'Ana',email:'ana@example.com',message:'A garden of six metres',page:'/contact',language:'en'}))body.set(k,v)
    const authorization='Basic '+Buffer.from('client:open sesame').toString('base64')
    const answer=await fetch(origin+'/api/contact',{method:'POST',body,headers:{origin,authorization,accept:'application/json'}})
    assert.equal(answer.status,502)
    assert.equal((await answer.json()).sent,false)
  })
  await step('the password covers pages, files and Markdown, also after a visit',async()=>{
    const authorization='Basic '+Buffer.from('client:open sesame').toString('base64')
    assert.equal((await get('/contact',{authorization})).status,200)
    for(const path of ['/contact','/contact.md','/sitemap.xml','/llms.txt','/it/contatti.md','/api/markdown/contact'])assert.equal((await get(path)).status,401,path)
    assert.equal((await get('/contact',{authorization:'Basic '+Buffer.from('client:wrong').toString('base64')})).status,401)
    assert.equal((await publish()).status,200)
  })
}finally{stop();sanity.close()}
if(failed.length){console.log(failed.length+' checks failed');process.exitCode=1}else console.log('All checks passed')
