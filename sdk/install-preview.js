import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {planFile} from './install-files.js'
import {extractSitePage} from './site-extract.js'

const preview='https://snapshot.invalid'
const policy="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'"
const read=(file,limit)=>planFile(file,text=>text,limit).original

function entry(dir,path){
  const name=decodeURIComponent(path).slice(1)
  if(name.split('/').some(part=>part.startsWith('.')))throw Error('Hidden project paths are excluded')
  const candidates=name && !name.endsWith('/')?[name.endsWith('.html')?name:name+'.html']:[]
  if(name)candidates.push(join(name,'index.html'))
  candidates.push('index.html')
  for(const file of candidates){
    const text=read(join(dir,file),2*1024*1024)
    if(text!==null)return text
  }
  throw Error('No static HTML found. Build the public website or export it before taking a snapshot.')
}

// Executed only in a fresh offline document. Preserve structure, never copy scripts, styling or arbitrary attributes.
function publicMarkup({path,origin}){
  const roots=document.querySelectorAll('[data-niwa-public]')
  const root=roots[0]
  const skip='form,input,textarea,select,option,datalist,output,script,style,template,noscript,svg,math,iframe,object,embed,video,audio,canvas,dialog,pre,code,address,[data-niwa],[data-niwa-private],[data-nosnippet],[inert],[aria-hidden="true"],[hidden],[contenteditable],[aria-live]'
  if(roots.length!==1 || !root.matches('main,article') || root.closest(skip) || document.querySelector('input[type=password]') ||
     decodeURIComponent(root.getAttribute('data-niwa-public'))!==decodeURIComponent(path))return null
  if([...document.querySelectorAll('link[rel~="stylesheet" i]')].some(link=>!link.disabled && !link.sheet))return null
  const doc=document.implementation.createHTMLDocument('')
  for(const meta of document.querySelectorAll('meta[name="robots" i],meta[name="niwasite" i]')){
    const hint=doc.createElement('meta')
    hint.name=meta.name
    hint.content=meta.content
    doc.head.append(hint)
  }
  let count=0,remaining=512*1024
  function walk(node,parent){
    if(++count>6000)throw Error()
    if(node.nodeType===Node.TEXT_NODE){
      remaining-=node.length
      if(remaining<0)throw Error()
      parent.append(node.data)
      return
    }
    if(node.nodeType!==Node.ELEMENT_NODE || node.matches(skip))return
    const style=getComputedStyle(node)
    if(style.display!=='contents'){
      if(!node.checkVisibility({opacityProperty:true,visibilityProperty:true,checkOpacity:true,checkVisibilityCSS:true}))return
      const box=node.getBoundingClientRect()
      if(box.right<=0 || box.left>=innerWidth || box.bottom<=0 || (box.width<=1 && box.height<=1))return
    }
    const tag=node.localName
    const element=doc.createElement(['main','article','nav','footer','a','button','h1','h2','h3','p','li','dt','dd','blockquote','figcaption','br'].includes(tag)?tag:'span')
    if(tag==='a'){
      if(!node.hasAttribute('href'))return
      const url=URL.parse(node.getAttribute('href'),location.href)
      if(!url || ![location.origin,origin].includes(url.origin) || url.username || url.password ||
          url.search || url.hash || node.hasAttribute('download'))return
      element.setAttribute('href',url.pathname)
    }
    if(node.hasAttribute('role'))element.setAttribute('role',node.getAttribute('role'))
    parent.append(element)
    for(const child of node.childNodes)walk(child,element)
  }
  walk(root,doc.body)
  return doc.documentElement.outerHTML
}

async function render(browser,dir,origin,path){
  const html=entry(dir,path)
  if(!extractSitePage(html,origin+path))throw Error('This page excludes website snapshots')
  const context=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce',locale:'en-US',timezoneId:'UTC'})
  try{
    const page=await context.newPage()
    let loaded=false,stylesReady=true,budget=24*1024*1024,requests=0
    // Chromium may retain an empty CSSStyleSheet after a failed load.
    page.on('requestfailed',request=>{if(request.resourceType()==='stylesheet')stylesReady=false})
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url())
      if(++requests>128 || req.method()!=='GET' || url.origin!==preview || url.username || url.password || req.frame()!==page.mainFrame())return route.abort()
      if(!loaded && req.isNavigationRequest() && url.href===preview+path){
        loaded=true
        return route.fulfill({body:html,contentType:'text/html; charset=utf-8',headers:{'content-security-policy':policy}})
      }
      const type=req.resourceType()
      if(!(type==='script' && /\.m?js$/i.test(url.pathname) || type==='stylesheet' && /\.css$/i.test(url.pathname)))return route.abort()
      try{
        const parts=decodeURIComponent(url.pathname).slice(1).split('/')
        if(parts.some(part=>!part || part.startsWith('.') || /[:\\\p{Cc}]/u.test(part)))return route.abort()
        const body=read(join(dir,...parts),Math.min(8*1024*1024,budget))
        if(body===null)return route.abort()
        budget-=Buffer.byteLength(body)
        return route.fulfill({body,contentType:type==='script'?'application/javascript':'text/css'})
      }catch{return route.abort()}
    })
    await page.goto(preview+path,{timeout:8000})
    await page.locator('main[data-niwa-public],article[data-niwa-public]').first().waitFor({timeout:2000})
    const markup=await page.evaluate(publicMarkup,{path,origin})
    const result=markup && extractSitePage(markup,origin+path)
    if(!stylesReady || page.url()!==preview+path || !result || (!result.page.headings.length && !result.page.text.length))throw Error()
    return result.page
  }catch{
    throw Error('Check local styles and mark one visible public main or article with data-niwa-public matching its path.')
  }finally{await context.close()}
}

export async function renderPages(dir,origin,paths){
  const {chromium}=await import('playwright-core').catch(()=>{throw Error('Snapshot preview needs a local playwright-core installation.')})
  const browser=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:'chrome',
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']})
    .catch(()=>{throw Error('Snapshot preview needs local Chrome or Playwright Chromium.')})
  try{
    const pages=[]
    for(const path of paths)pages.push(await render(browser,dir,origin,path))
    return pages
  }finally{await browser.close()}
}
