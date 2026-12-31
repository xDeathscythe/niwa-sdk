// Keep anonymous page views together before there is a conversation to resume.
export function trafficSession(key,enabled,session){
  const name='niwa_traffic_'+key
  try{
    if(!enabled){sessionStorage.removeItem(name);return session}
    const [id,until]=(sessionStorage.getItem(name)||'').split(':')
    const now=Date.now(),ttl=1800000
    session??=Number(until)>now && Number(until)<=now+ttl && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)?id:crypto.randomUUID()
    sessionStorage.setItem(name,session+':'+(now+ttl))
  }catch{/* The current page can still use an in-memory session. */}
  return session
}

// The navigation event covers pushState and replaceState. Older browsers only emit popstate on traversal.
export function watchRoutes(update,signal){
  if(window.navigation)window.navigation.addEventListener('currententrychange',update,{signal})
  else for(const key of ['pushState','replaceState']){
    const original=history[key]
    const wrapper=function(...args){
      const result=original.apply(this,args)
      if(!signal.aborted)queueMicrotask(update)
      return result
    }
    history[key]=wrapper
    signal.addEventListener('abort',()=>{if(history[key]===wrapper)history[key]=original},{once:true})
  }
  window.addEventListener('popstate',update,{signal})
}

export function engagement(track,signal){
  let active
  signal.addEventListener('abort',()=>active?.abort(),{once:true})
  return ()=>{
    active?.abort()
    if(signal.aborted || !track)return
    active=new AbortController()
    const page=location.pathname,stop=active
    const emit=(name,value)=>{if(page===location.pathname)track(name,undefined,value)}
    const after=(ms,name)=>{
      const id=setTimeout(()=>emit(name),ms)
      stop.signal.addEventListener('abort',()=>clearTimeout(id),{once:true})
    }
    after(10000,'engaged_view')
    if(['blog','article'].includes(document.documentElement.dataset.niwaPageType) || document.querySelector('article[itemtype$="/BlogPosting"]'))after(20000,'blog_read')
    function scroll(){
      const height=document.documentElement.scrollHeight-innerHeight
      if(height<=0 || scrollY<height/2)return
      window.removeEventListener('scroll',scroll)
      emit('scroll_depth',Math.min(100,Math.round(100*scrollY/height)))
    }
    window.addEventListener('scroll',scroll,{passive:true,signal:stop.signal})
  }
}
