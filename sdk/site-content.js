import {endpoint} from './api.js'
import {closeCopy} from './close-copy.js'
import {styleSheet} from './style-sheet.js'

// Named slots on the merchant's own page: <h1 data-niwa-slot="hero-title">Text</h1>. Niwa writes plain text into Text nodes,
// a checked link and a checked image. No HTML, script, style sheet or other attribute ever comes from the server.
const textTags=new Set(['H1','H2','H3','H4','H5','H6','P','SPAN','STRONG','EM','B','I','SMALL','LI','DT','DD','DIV','FIGCAPTION',
  'SUMMARY','BUTTON','LABEL','BLOCKQUOTE','TD','TH'])
export const slotName=value=>typeof value==='string' && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(value)
export const kindOf=tag=>tag==='A'?'link':tag==='IMG'?'image':textTags.has(tag)?'text':undefined

export function safeLink(value,origin){
  if(typeof value!=='string' || !value || value.length>2000 || /\p{Cc}/u.test(value))return
  const url=URL.parse(value,origin)
  if(!url || url.username || url.password)return
  return ['https:','mailto:','tel:'].includes(url.protocol) || url.protocol==='http:' && url.origin===origin ? url.href : undefined
}
// Images stay on the merchant's site or in its Niwa media library.
export function safeImage(value,origin,base,store){
  const link=safeLink(value,origin),url=link && new URL(link)
  return url && ['http:','https:'].includes(url.protocol) &&
    (url.origin===origin || url.origin===base && url.pathname.startsWith('/media/'+store+'/')) ? url.href : undefined
}

const tagOf=value=>{try{return value?Intl.getCanonicalLocales(value.replaceAll('_','-'))[0].toLowerCase():''}catch{return ''}}
const languageOf=node=>tagOf(node.closest('[lang]')?.lang)
const plain=node=>[...node.childNodes].every(child=>child.nodeType===3)
const live=value=>!value.until || Date.parse(value.until)>Date.now()
const marked=()=>[...document.querySelectorAll('[data-niwa-slot]')].flatMap(node=>{
  const slot=node.dataset.niwaSlot,kind=kindOf(node.tagName)
  return kind && slotName(slot)?[{node,slot,kind,language:languageOf(node)}]:[]
})
const box=()=>document.querySelector('[data-niwa-announcement]')

async function read(root,query=''){
  const res=await fetch(root+'/site-content'+query,{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(6000)})
  if([402,403,404].includes(res.status))return {slots:[],tests:[]}
  if(!res.ok)throw Error('Site content is unavailable.')
  const data=await res.json()
  if(!Array.isArray(data?.slots) || !Array.isArray(data.tests))throw Error('Site content is unavailable.')
  return data
}

// For server rendering (Next.js, Astro, Express): <h1 data-niwa-slot="hero-title">{site['hero-title']?.text ?? 'Original'}</h1>.
// The first response already has the published text, so nothing moves in the browser. A failure returns no values.
export async function loadSiteContent({base,store,language=''}){
  const {slots}=await read(endpoint({base,store})).catch(()=>({slots:[]}))
  return Object.fromEntries(slots.filter(v=>v.language===tagOf(language) && live(v)).map(({slot,text,href,src,alt})=>[slot,{text,href,src,alt}]))
}

// Text nodes stay in place, because React and other frameworks keep references to them.
function setText(node,value){
  const [first,...rest]=node.childNodes
  if(first)first.data=value
  else node.append(value)
  for(const child of rest)child.data=''
}
const attribute=(node,name,value)=>{
  if(node.getAttribute(name)===(value??null))return
  if(value==null)node.removeAttribute(name)
  else node.setAttribute(name,value)
}

function storage(area,key,value){
  try{
    if(value===undefined)return JSON.parse(area().getItem(key)||'null')
    if(value===null)area().removeItem(key)
    else area().setItem(key,JSON.stringify(value))
  }catch{/* Blocked storage only costs the cached first paint. */}
  return null
}

// The owner opens these links from their own chat. The one-time value leaves the address bar at once.
function ownerLink(store,key){
  const saved=storage(()=>sessionStorage,key)
  const params=new URLSearchParams(location.hash.slice(1))
  const mode=params.has('niwa_slots')?'slots':params.has('niwa_preview')?'preview':''
  const token=params.get('niwa_'+mode)
  if(window.top!==window || !mode || params.get('niwa_store')!==store || !/^[\w-]{43}$/.test(token))
    return saved?.until>Date.now()?saved:null
  try{history.replaceState(history.state,'',location.pathname+location.search)}catch{return null}
  const link={mode,token,until:Date.now()+(mode==='slots'?600000:1800000)}
  storage(()=>sessionStorage,key,link)
  return link
}

function notice(content,close){
  const host=document.createElement('div')
  host.dataset.niwaNotice=''
  const root=host.attachShadow({mode:'open'})
  styleSheet(root,`:host{all:initial;position:fixed;z-index:2147482000;bottom:20px;left:104px;right:104px;display:flex;justify-content:center;pointer-events:none}
    div{pointer-events:auto;display:flex;align-items:center;gap:12px;max-width:560px;padding:12px 16px;border-radius:14px;background:#17171b;color:#fff;
      font:500 15px/1.4 system-ui,sans-serif;box-shadow:0 8px 28px #0003}
    a{color:inherit;text-underline-offset:3px}
    button{all:unset;cursor:pointer;min-width:24px;min-height:24px;text-align:center;font-size:18px;line-height:24px;border-radius:6px}
    button:focus-visible,a:focus-visible{outline:2px solid #fff;outline-offset:2px}
    @media(max-width:640px){:host{left:16px;right:16px;bottom:92px}}`)
  const row=document.createElement('div')
  const button=document.createElement('button')
  button.type='button'
  button.textContent='×'
  button.setAttribute('aria-label',closeCopy[tagOf(document.documentElement.lang).split('-')[0]]??closeCopy.en)
  button.onclick=()=>{host.remove();close()}
  row.append(...content,button)
  root.append(row)
  document.body.append(host)
  return host
}

function announcementNodes({text,href,label},origin){
  const words=document.createElement('span'),url=safeLink(href,origin)
  words.dir='auto'
  words.textContent=text
  if(!url)return [words]
  const link=document.createElement('a')
  link.href=url
  if(!label){link.append(words);return [link]}
  link.textContent=label
  return [words,link]
}

const mounts=new Map()
let barStyle
export function mountSiteContent(options){
  const root=endpoint(options),{store}=options,base=new URL(root).origin,origin=location.origin
  const active=mounts.get(root)
  if(active){active.users++;return active.handle}
  const cacheKey='niwa:site:'+root,linkKey='niwa:site-link:'+root
  const link=ownerLink(store,linkKey)
  const touched=new Map(),held=new Set(),painted=new WeakSet(),assigned=new Map(),joining=[],controller=new AbortController()
  let payload=link?{slots:[],tests:[]}:storage(()=>localStorage,cacheKey)??{slots:[],tests:[]}
  let enter,bar,ribbon,shown='',frame,watching=false,floating=false,waited=false,disposed=false

  // Elements the visitor has already seen. Only their size must not change; a new element gets its value before its first frame.
  function seen(){
    for(const {node} of marked())painted.add(node)
    if(box())painted.add(box())
  }
  const release=node=>{node.style.minHeight='';held.delete(node);leaving.unobserve(node)}
  // Off screen the extra space goes away unnoticed.
  const leaving=new IntersectionObserver(rows=>{for(const {target,isIntersecting} of rows)if(!isIntersecting)release(target)})
  // A seen slot that gets shorter keeps its height while it is on screen, so the content below does not move.
  function hold(node){
    if(!painted.has(node))return ()=>{}
    const before=getComputedStyle(node).height
    return ()=>{
      if(!before.endsWith('px') || !(parseFloat(getComputedStyle(node).height)<parseFloat(before)))return
      node.style.minHeight=before
      held.add(node)
      leaving.observe(node)
    }
  }
  const values={
    text:{get:node=>plain(node)?[...node.childNodes].map(child=>child.data):null,
      set(node,value){if(node.textContent!==value){const keep=hold(node);setText(node,value);keep()}},
      reset(node,parts){if(plain(node) && node.textContent!==parts.join(''))[...node.childNodes].forEach((child,i)=>{child.data=parts[i]??''})}},
    href:{get:node=>[node.getAttribute('href')],set:(node,value)=>attribute(node,'href',safeLink(value,origin)??node.getAttribute('href')),
      reset:(node,[value])=>attribute(node,'href',value)},
    alt:{get:node=>[node.getAttribute('alt')],set:(node,value)=>attribute(node,'alt',value),reset:(node,[value])=>attribute(node,'alt',value)},
    src:{get:node=>[['src','srcset','sizes','style'].map(name=>node.getAttribute(name)),sources(node).map(source=>source.getAttribute('media'))],
      set(node,value){
        const url=safeImage(value,origin,base,store)
        if(!url || node.getAttribute('src')===url && !node.hasAttribute('srcset'))return
        const width=Number(node.getAttribute('width'))||(node.naturalWidth && node.clientWidth)
        const height=Number(node.getAttribute('height'))||(node.naturalWidth && node.clientHeight)
        if(width && height){
          node.style.aspectRatio=width+' / '+height
          if(getComputedStyle(node).objectFit==='fill')node.style.objectFit='cover'
        }
        for(const source of sources(node))source.setAttribute('media','not all')
        for(const name of ['srcset','sizes'])node.removeAttribute(name)
        node.setAttribute('src',url)
      },
      reset(node,[list,media]){
        ['src','srcset','sizes','style'].forEach((name,i)=>attribute(node,name,list[i]))
        sources(node).forEach((source,i)=>attribute(source,'media',media[i]))
      }}
  }
  function sources(node){return node.parentElement?.tagName==='PICTURE'?[...node.parentElement.querySelectorAll('source')]:[]}
  const fields={text:['text'],link:['text','href'],image:['src','alt']}

  function write({node,kind},value){
    const saved=touched.get(node)??{}
    for(const name of fields[kind]){
      const wanted=value?.[name]
      if(typeof wanted==='string'){
        if(!Object.hasOwn(saved,name)){
          const original=values[name].get(node)
          if(!original)continue
          saved[name]=original
        }
        values[name].set(node,wanted)
      }else if(Object.hasOwn(saved,name)){
        values[name].reset(node,saved[name])
        delete saved[name]
      }
    }
    if(Object.keys(saved).length)touched.set(node,saved)
    else touched.delete(node)
  }
  const pick=(slot,language)=>payload.slots.find(v=>v.slot===slot && v.language===language && live(v))

  function announce(){
    const value=pick('announcement',tagOf(document.documentElement.lang))??pick('announcement','')
    const place=box(),key=value?JSON.stringify([value.text,value.href,value.label]):''
    // A client-rendered site adds its own bar later. Give it a moment before showing one above the page.
    if(value && !place && !waited)return
    const arrived=floating && place && !painted.has(place)
    if(key===shown && !arrived && (!key || bar?.isConnected || storage(()=>sessionStorage,linkKey+':bar')===key))return
    bar?.remove()
    bar?.restore?.()
    bar=undefined
    floating=false
    shown=key
    if(!value || typeof value.text!=='string')return
    const float=()=>{
      if(storage(()=>sessionStorage,linkKey+':bar')===key)return
      floating=true
      bar=notice(announcementNodes(value,origin),()=>storage(()=>sessionStorage,linkKey+':bar',key))
    }
    if(!place)return float()
    // The site's own bar keeps its nodes, hidden. Niwa only adds one element of its own.
    const children=[...place.childNodes].map(node=>[node,node.nodeType===3?node.data:node.hidden]),hidden=place.hidden,height=place.offsetHeight
    for(const [node] of children)if(node.nodeType===3)node.data='';else node.hidden=true
    bar=document.createElement('span')
    bar.append(...announcementNodes(value,origin).flatMap((node,i)=>i?[' ',node]:[node]))
    bar.restore=()=>{
      for(const [node,value] of children)if(node.nodeType===3)node.data=value;else node.hidden=value
      place.hidden=hidden
      delete place.dataset.niwaBar
    }
    if(!barStyle){
      // Only for a bar the site left empty or hidden. Zero specificity: any rule of the site wins. Font and color come from the site.
      barStyle=new CSSStyleSheet()
      barStyle.replaceSync(`:where([data-niwa-bar]){padding:.75em 1em;text-align:center;border-block:1px solid color-mix(in srgb,currentColor 16%,transparent)}
        :where([data-niwa-bar] a){color:inherit;font-weight:600;text-decoration-thickness:1px;text-underline-offset:.22em}`)
      document.adoptedStyleSheets=[...document.adoptedStyleSheets,barStyle]
    }
    if(hidden||!children.length)place.dataset.niwaBar=''
    place.append(bar)
    place.hidden=false
    // A bar that opens after the visitor already saw the page would push everything down. Show it above the page this time;
    // the next page has it in place from the first frame.
    if(painted.has(place) && place.offsetHeight!==height){
      const inline=bar
      inline.restore()
      inline.remove()
      bar=undefined
      float()
    }
  }

  function apply(){
    frame=undefined
    if(disposed || link?.mode==='slots')return
    const present=new Set()
    for(const item of marked()){
      const test=payload.tests.find(row=>row.slot===item.slot && row.language===item.language)
      if(test)present.add(test.id)
      const variant=test && assigned.get(test.id)===true?test.variant:null
      const value=pick(item.slot,item.language)
      if(value || variant || touched.has(item.node))write(item,variant?{...value,...variant}:value)
    }
    for(const node of touched.keys())if(!node.isConnected)touched.delete(node)
    announce()
    seen()
    // A visitor joins a test only when its slot is on the page and the site has analytics permission.
    if(enter)for(const id of present)if(!assigned.has(id)){
      assigned.set(id,enter.saved(id))
      if(assigned.get(id))schedule()
      joining.push(enter.slot(id).then(variant=>{assigned.set(id,variant);schedule()}))
    }
  }
  function schedule(){frame??=requestAnimationFrame(apply)}
  const observer=new MutationObserver(schedule)
  // While changes are observed, apply() handles each new element in its first frame. Before that, everything present was painted
  // if a network round trip passed or the document already produced a frame. The paint entry itself arrives too late to ask.
  function watch(late=document.timeline.currentTime>0){
    if(late && !watching)seen()
    apply()
    watching=payload.slots.length>0 || payload.tests.length>0
    if(payload.slots.length || payload.tests.length)observer.observe(document.documentElement,
      {childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['href','src','srcset','lang']})
    else observer.disconnect()
  }
  async function refresh(){
    try{
      const next=await read(root,link?.mode==='preview'?'?preview='+link.token:'')
      if(disposed)return
      payload=next
      if(!link)storage(()=>localStorage,cacheKey,next.slots.length||next.tests.length?{slots:next.slots,tests:next.tests}:null)
      watch(true)
    }catch{/* The last published values stay. */}
  }
  async function inspect(){
    if(document.readyState!=='complete')await new Promise(resolve=>addEventListener('load',resolve,{once:true}))
    await new Promise(resolve=>setTimeout(resolve,700))
    if(disposed)return
    const place=box()
    const slots=[...marked().map(({node,slot,kind,language})=>({slot,kind,language,...(kind==='image'
      ?{src:node.getAttribute('src'),alt:node.getAttribute('alt')}
      :{text:plain(node)?node.textContent.trim():null,...(kind==='link'&&{href:node.getAttribute('href')})})})),
    ...(place?[{slot:'announcement',kind:'announcement',language:languageOf(place),text:place.textContent.trim()}]:[])].slice(0,200)
    const res=await fetch(root+'/site-slots',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
      headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
      body:JSON.stringify({nonce:link.token,path:location.pathname,slots})}).catch(()=>null)
    if(!disposed)bar=notice(['Niwa '+(res?.ok?'✓ '+slots.length:'!')],()=>storage(()=>sessionStorage,linkKey,null))
  }

  const start=()=>{
    if(disposed)return
    if(link?.mode==='slots')return inspect()
    setTimeout(()=>{waited=true;if(!disposed && watching)schedule()},1500)
    watch()
    if(link)ribbon=notice(['Niwa · Preview'],()=>{storage(()=>sessionStorage,linkKey,null);location.reload()})
    return refresh()
  }
  const ready=document.body?Promise.resolve(start()):
    new Promise(resolve=>document.addEventListener('DOMContentLoaded',()=>resolve(start()),{once:true,signal:controller.signal}))
  addEventListener('pageshow',e=>{if(e.persisted && !link)void refresh()},{signal:controller.signal})
  addEventListener('resize',()=>{for(const node of held)release(node)},{signal:controller.signal})
  const handle={ready,refresh,
    // `tests` comes from the widget's own consent-aware session (experiments.js).
    // Resolves once this page's tests are assigned, so the first page view already carries the visitor token.
    test(tests){
      const settled=Promise.resolve(ready).then(()=>{
        if(disposed)return
        enter=tests
        apply()
        return Promise.allSettled(joining)
      })
      return Promise.race([settled,new Promise(resolve=>setTimeout(resolve,2500))])
    },
    destroy(){
      const current=mounts.get(root)
      if(!current || --current.users)return
      mounts.delete(root)
      disposed=true
      controller.abort()
      observer.disconnect()
      cancelAnimationFrame(frame)
      for(const [node,saved] of touched)for(const name of Object.keys(saved))values[name].reset(node,saved[name])
      for(const node of held)release(node)
      leaving.disconnect()
      bar?.remove()
      bar?.restore?.()
      ribbon?.remove()
    }}
  mounts.set(root,{users:1,handle})
  return handle
}
