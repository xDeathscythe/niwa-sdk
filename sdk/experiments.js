// Separate from the widget's private, per-mount conversation session.
export function pageTests(root,consent,request){
  const key='niwa:test:'+root
  let token
  function allowed(){
    return consent===true && typeof window!=='undefined' && window.top===window &&
      navigator.doNotTrack!=='1' && !navigator.globalPrivacyControl
  }
  if(typeof window!=='undefined' && (consent===false || (consent===true && !allowed()))){
    try{sessionStorage.removeItem(key)}catch{}
  }
  async function enterPage(catalog,current=()=>true){
    token=undefined
    const paths=catalog.widget?.experimentPaths
    if(!allowed() || !paths?.length || !current())return false
    try{
      if(new URL(catalog.store.url).origin!==location.origin)return false
      const page=new URL(location.href)
      const path=page.pathname.replace(/\/$/,'')||'/'
      const previous=JSON.parse(sessionStorage.getItem(key)||'null')
      const valid=previous?.until>Date.now() && /^[0-9a-f]{8}(?:-[0-9a-f]{4})-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(previous.token)
      if(valid)token=previous.token
      if(!paths.includes(path) || document.hidden || page.hash ||
        [...page.searchParams.keys()].some(k=>!['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].includes(k)))return false
      const visit=valid?previous:{token:crypto.randomUUID(),until:Date.now()+30*86400000}
      if(!valid)sessionStorage.setItem(key,JSON.stringify(visit))
      const result=await request('/experiment',{consent:true,path,token:visit.token},AbortSignal.timeout(4000))
      if(!result.active || !paths.includes(result.path) || !current() || !allowed() ||
        location.href!==page.href || document.hidden)return false
      token=visit.token
      if(result.path===path){
        if(visit.redirected)sessionStorage.setItem(key,JSON.stringify({token,until:visit.until}))
        return false
      }
      if(Date.now()-visit.redirected<10000)return false
      const target=new URL(result.path,page)
      if(target.origin!==page.origin || target.username || target.password ||
        target.pathname!==result.path || target.search || target.hash)return false
      sessionStorage.setItem(key,JSON.stringify({...visit,redirected:Date.now()}))
      target.search=page.search
      location.replace(target.href)
      return true
    }catch{
      // The original page stays usable when storage is blocked or assignment times out.
      return false
    }
  }
  // A slot test needs no second page address. The same tab-scoped visitor token carries the conversion.
  const slot={
    saved(id){
      try{return allowed()?JSON.parse(sessionStorage.getItem(key)||'null')?.slots?.[id]:undefined}catch{return undefined}
    },
    async slot(id){
      if(!allowed() || document.hidden)return false
      try{
        const previous=JSON.parse(sessionStorage.getItem(key)||'null')
        const visit=previous?.until>Date.now()?previous:{token:crypto.randomUUID(),until:Date.now()+30*86400000}
        // Store before asking. Without storage a visitor would count again on every page.
        sessionStorage.setItem(key,JSON.stringify(visit))
        const {active,variant}=await request('/experiment',{consent:true,test:id,token:visit.token},AbortSignal.timeout(4000))
        if(!allowed())return false
        const latest=JSON.parse(sessionStorage.getItem(key)||'null')??visit
        sessionStorage.setItem(key,JSON.stringify({...latest,slots:{...latest.slots,[id]:active===true && variant===true}}))
        if(active)token=visit.token
        return active===true && variant===true
      }catch{return false}
    }
  }
  return {enterPage,slot,get token(){return token && allowed()?token:undefined}}
}
