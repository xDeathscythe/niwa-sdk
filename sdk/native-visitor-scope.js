import {boot} from './native-visitor-runtime.js'

/** Hours the way the visitor reads them in the language of the chat: 17:37 in Serbian, 5:37 PM in American English. */
export function clock(locale){
  const own=navigator.languages?.find(tag=>tag.split('-')[0]===locale.split('-')[0])
  const format=new Intl.DateTimeFormat(own??locale,{hour:'numeric',minute:'2-digit'})
  return date=>format.format(date)
}
// Text written by a model may name any address. A link or picture stays only when `trusted` knows where it leads; the rest is plain text.
function keepTrusted(html,trusted){
  const page=document.createElement('template')
  page.innerHTML=html
  for(const node of page.content.querySelectorAll('a,img,video,source,iframe')){
    if(trusted(node.getAttribute(node.tagName==='A'?'href':'src')))continue
    node.replaceWith(...(node.tagName==='A'?node.childNodes:[node.getAttribute('alt')||'']))
  }
  return page.innerHTML
}
// The original helpers write every time as AM or PM and link every address.
function helpers(time,trusted){
  let utils
  return {get Utils(){return utils},set Utils(value){
    utils={...value,formatTime:date=>time(new Date(date)),sanitizeHtml:html=>keepTrusted(value.sanitizeHtml(html),trusted)}
  }}
}

function memory(changed) {
  const data = new Map()
  return {
    getItem:key => data.get(key) ?? null,
    setItem(key,value) {
      data.set(key,String(value))
      if(key==='niwa_ai_last_activity')changed?.()
    },
    removeItem:key => data.delete(key)
  }
}

// The Shopify adapter installs its own fetch and beacon handlers. Keep those, the session
// cookie and the chat history entirely local to this mount. Only the SDK calls the network.
export function startVisitor(config,fetch,signal,trusted=()=>false,changed) {
  function scoped(source,overrides={}) {
    if (!source) return source
    overrides.addEventListener = (type,listener,options) => source.addEventListener(type,listener,
      {...(typeof options==='boolean' ? {capture:options} : options),signal})
    return new Proxy(overrides,{get(target,key) {
      if (Object.hasOwn(target,key)) return target[key]
      const value = source[key]
      return typeof value === 'function' ? value.bind(source) : value
    }})
  }
  const timers = new Set(), frames = new Set(), observers = new Set()
  function observe(Base) {
    if (!Base) return Base
    return class extends Base {
      observe(...args) { if (!signal.aborted) {observers.add(this); super.observe(...args)} }
      disconnect() { observers.delete(this); super.disconnect() }
    }
  }
  const scope = {
    fetch,sessionStorage:memory(),localStorage:memory(changed),
    document:scoped(document,{cookie:'',body:scoped(document.body),readyState:'complete'}),
    navigator:{language:navigator.language,clipboard:navigator.clipboard},
    MutationObserver:observe(window.MutationObserver),ResizeObserver:observe(window.ResizeObserver),
    setInterval(fn,delay) {
      if (signal.aborted) return
      const id = setInterval(fn,delay)
      timers.add(id)
      return id
    },
    setTimeout(fn,delay,...args) {
      if (signal.aborted) return
      const id = setTimeout(() => {timers.delete(id); fn(...args)},delay)
      timers.add(id)
      return id
    },
    clearInterval(id) { timers.delete(id); clearInterval(id) },
    clearTimeout(id) { timers.delete(id); clearTimeout(id) },
    requestAnimationFrame(fn) {
      if (signal.aborted) return
      const id = requestAnimationFrame(time => {frames.delete(id); fn(time)})
      frames.add(id)
      return id
    },
    cancelAnimationFrame(id) { frames.delete(id); cancelAnimationFrame(id) }
  }
  scope.window = scoped(window,{
    ...scope,NiwaAI:config,Niwa:helpers(clock(config.language),trusted),NiwaAIFrontend:{},NiwaShopify:{},niwaAI:{},
    matchMedia:query => scoped(window.matchMedia(query)),visualViewport:scoped(window.visualViewport)
  })
  signal.addEventListener('abort',() => {
    for (const id of timers) clearTimeout(id)
    for (const id of frames) cancelAnimationFrame(id)
    for (const observer of observers) observer.disconnect()
  },{once:true})
  boot(scope)
  return scope.window
}
