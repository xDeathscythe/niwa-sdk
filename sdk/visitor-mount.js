import {createNiwa,endpoint} from './api.js'
import {visitorMarkup} from './native-visitor-markup.js'
import {workspaceVisitor} from './native-workspace.js'
import {captureCheck} from './check.js'
import {captureCartLink,takeCartLink} from './recovery-link.js'
import {languageTag} from './language-tag.js'
import {styleSheet} from './style-sheet.js'
import {ownerDock} from './site-dock.js'

// One visitor chat for every installation: a shop, an appointment page or an agency with its own backend.
// This file draws the launcher. `load` brings the chat when the visitor opens it, or earlier while the browser is idle.
export function mountVisitor(settings,load) {
  captureCheck()
  const shop=settings.shop===true
  if(shop)captureCartLink()
  const {store}=settings
  const options=shop?{...settings,base:location.origin,workspaceBase:settings.base}:settings
  if(!shop && new URL(settings.base).origin!==location.origin)throw new TypeError('Use the storefront origin')
  const hosted=!shop && options.serviceId!==undefined
  if(hosted && (!options.workspaceBase || !options.serviceId))throw new TypeError('Choose a workspace and service')
  const ajax=endpoint({base:settings.base,store})+'/chat'
  const host=document.createElement('div'),style=styleSheet()
  host.dataset.niwa=store
  const controller=new AbortController(),waiting=new AbortController(),{signal}=controller
  const site=hosted||shop?null:createNiwa({base:settings.base,store,analyticsConsent:false})
  let workspace=workspaceVisitor(options,signal,host,()=>chat?.close(),destroy)
  let context,chat,loading,disposed=false,restoring=false,started=false

  function cleanup(){
    if(signal.aborted)return
    chat?.destroy()
    controller.abort()
    style.remove()
    host.remove()
  }
  // `again` is true when the site is about to mount the same store again. The next mount continues the conversation.
  function destroy(again){
    disposed=true
    if(again===true && !signal.aborted)chat?.keep(true)
    cleanup()
  }
  // Rejects when the file cannot be loaded, so the next click tries again.
  function boot(){
    if(!context || signal.aborted)return Promise.resolve()
    return loading??=load().then(({startChat})=>{
      if(signal.aborted)return
      waiting.abort()
      chat=startChat(context)
      return chat
    }).catch(error=>{loading=undefined;throw error})
  }
  async function open(id){
    await ready
    if(!context || host.hidden || signal.aborted)return
    context.pill?.setAttribute('aria-busy','true')
    // A cart from a reminder link is the subject of this visit. The product in the address waits.
    try{await boot()}
    finally{context.pill?.removeAttribute('aria-busy')}
    return chat?.open(restoring?null:id)
  }
  async function openBooking(id){
    if(disposed || host.hidden)return
    if(!started)await ready
    if(host.hidden || signal.aborted)return context?undefined:options.onBook?.()
    return (await boot())?.openBooking(id)
  }

  // Two snippets on one page draw one chat. The owner's check still counts both.
  function taken(){
    const other=document.querySelector('.niwa-widget')
    if(other && workspace?.checking)document.body.append(host)
    return !!other
  }
  async function start(){
    const target=options.target && document.querySelector(options.target)
    if(options.target && !target)return cleanup()
    let data=await site?.catalog()
    // A shop can point at an agency backend, which describes its own topics and calendar.
    if(signal.aborted || site && data?.store?.id!==store || taken())return
    let api=site
    if(workspace)data=await workspace.connect(data).catch(error=>{
      if(!shop || workspace.preview)throw error
      if(error.status===402 || options.onBook)return
      // The launcher stays, and opening it asks the Hub again.
      return workspace.offline()
    })
    if(shop && data?.widget?.agency?.topics?.length){
      api=createNiwa({base:settings.base,store,analyticsConsent:false})
      workspace=undefined
    }
    const agency=data?.widget?.agency
    if(signal.aborted || !Array.isArray(agency?.topics))return cleanup()
    if(taken())return host.isConnected?undefined:cleanup()
    if(data.widget.on===false){
      if(workspace?.checking){
        host.hidden=true
        document.body.append(host)
        workspace.mount()
      }
      if(shop)return data
      return
    }
    const locale=languageTag(options.locale,data.widget.lang!=='auto' && data.widget.lang,document.documentElement.lang,shop && navigator.language)
    if(target && !target.isConnected)return cleanup()
    const config=visitorMarkup(host,style,data,locale,ajax,!!workspace,signal,options.labels,!!target)
    ;(target||document.body).append(host)
    const pill=host.querySelector('.niwa-morph__pill,.niwa-center__pill')
    context={options,shop:shop && !!workspace,api,workspace,data,agency,host,style,config,locale,ajax,signal,pill,takeCartLink,
      destroy,fallback:()=>options.onBook?.()}
    const wake=()=>void boot().catch(()=>{})
    pill?.addEventListener('click',()=>void open().catch(()=>{}),{signal:waiting.signal})
    pill?.addEventListener('keydown',event=>{
      if(event.target!==event.currentTarget || !['Enter',' '].includes(event.key))return
      event.preventDefault()
      void open().catch(()=>{})
    },{signal:waiting.signal})
    for(const name of ['pointerenter','focusin','touchstart'])pill?.addEventListener(name,wake,{signal:waiting.signal,passive:true,once:true})
    workspace?.mount(openBooking)
    const link=shop?()=>{captureCartLink();const token=takeCartLink();if(token!==undefined){restoring=true;void boot().then(c=>c?.restore(token)).catch(()=>{}).finally(()=>{restoring=false})}}:null
    if(link){
      window.addEventListener('hashchange',link,{signal})
      link()
    }
    if(target){
      await boot()
      if(workspace?.landing && !restoring)await chat?.open(workspace.landing)
      return data
    }
    if(workspace?.resumed?.open)void open(null).catch(()=>{})
    const prompts=workspace?.presentation
    if(workspace && (workspace.referral || prompts.attention?.enabled || prompts.leave?.enabled))wake()
    else if(!navigator.connection?.saveData && !workspace?.checking){
      const idle=()=>(window.requestIdleCallback??setTimeout)(wake)
      const later=()=>{const timer=setTimeout(idle,1500);waiting.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})}
      if(document.readyState==='complete')later()
      else window.addEventListener('load',later,{once:true,signal:waiting.signal})
    }
    return data
  }
  signal.addEventListener('abort',()=>waiting.abort(),{once:true})
  const ready=start().catch(cleanup).then(data=>{started=true;return data})
  const hub=shop?settings.base:options.workspaceBase
  if(hub)void ready.then(()=>ownerDock({base:hub,store}))
  return {ready,open,openBooking,destroy,close(){chat?.close()},
    /** The product on the page after a client-side route change. The next opening starts with it. */
    setProduct(id){workspace?.show(id);chat?.renew()}}
}
