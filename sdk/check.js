import {endpoint} from './api.js'

// Only an explicit check from the owner dashboard gets a receipt. Do not store the
// fragment in a cookie or send page contents, visit IDs or the address back to Niwa.
export const version='0.1.100'
let pending
export function captureCheck(){
  if(window.top!==window || !location.hash.startsWith('#niwa_check='))return
  const params=new URLSearchParams(location.hash.slice(1))
  const nonce=params.get('niwa_check'),store=params.get('niwa_store')
  const page=params.get('niwa_page')==='1'
  const preview=params.get('niwa_conversion')==='1'
  if(params.size!==(page||preview?3:2) || !store || !/^[\w-]{43}$/.test(nonce))return
  try{history.replaceState(history.state,'',location.origin+location.pathname+location.search)}
  catch{return}
  document.documentElement.dataset.niwaChecking=store
  pending={nonce,store,page,preview,until:Date.now()+120000}
}

export function conversionCheck(store){
  if(pending?.store===store && pending.preview && pending.until>Date.now())return pending.nonce
}

export function installing(store){
  return document.documentElement.dataset.niwaChecking===store
}

export function reportCheck(options,merchant,host,launcher,panel,enabled,serviceId,wait=true){
  if(!pending || pending.preview || pending.until<=Date.now() || merchant.id!==pending.store || !host.isConnected)return
  const target=new URL(merchant.url)
  if(target.origin!==location.origin)return
  const {nonce,page}=pending
  const visible=launcher.hidden?panel:launcher
  const rect=visible.getBoundingClientRect()
  const shown=rect.width>0 && rect.height>0 && rect.bottom>0 && rect.right>0 && rect.left<innerWidth && rect.top<innerHeight &&
    (visible.checkVisibility?.({opacityProperty:true,visibilityProperty:true})??true)
  const samePath=page||location.pathname.replace(/\/$/,'')===target.pathname.replace(/\/$/,'')
  const state=!samePath?'redirected':document.querySelectorAll('[data-niwa]').length>1?'duplicate':
    !enabled?'disabled':shown?'ready':'hidden'
  // On a first visit a site may cover chat with its own privacy choice.
  // Only an owner check waits for the declared blocker. Never make the choice here.
  const blocker='[data-niwa-check-pending]'
  if(wait && state==='hidden' && !host.hidden && document.querySelector(blocker)){
    const attempt=pending
    const resume=()=>{
      observer.disconnect()
      clearTimeout(timer)
      if(pending===attempt)reportCheck(options,merchant,host,launcher,panel,enabled,serviceId,false)
    }
    const observer=new MutationObserver(()=>{
      if(!host.isConnected || pending!==attempt || !document.querySelector(blocker))resume()
    })
    const timer=setTimeout(resume,Math.min(90000,pending.until-Date.now()-5000))
    observer.observe(document.documentElement,{childList:true,subtree:true,attributeFilter:['data-niwa-check-pending']})
    return
  }
  pending=undefined
  void fetch(endpoint(options)+(page?'/page-check':'/installation'),{method:'POST',mode:'cors',credentials:'omit',
    headers:{'Content-Type':'application/json'},redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(8000),body:JSON.stringify(page?{nonce,path:location.pathname,state}:
      {nonce,version,state,serviceId:state==='ready'?serviceId:undefined})}).catch(()=>{})
}
