import {mountVisitor} from '../visitor-mount.js'

// A module has no document.currentScript. Accept only a single matching installation.
const chat=new URL(typeof NIWA_CHAT==='string'?NIWA_CHAT:'/niwa-chat.js',import.meta.url).href
const scripts=[...document.querySelectorAll('script[type="module"][data-store][data-service]')]
  .filter(script=>script.src===import.meta.url)
if(scripts.length===1){
  const script=scripts[0]
  const {store,service,locale,analyticsConsent,referralConsent}=script.dataset
  script.niwa=mountVisitor({
    base:location.origin,workspaceBase:new URL(import.meta.url).origin,store,serviceId:service,locale,target:script.dataset.target,
    measurement:script.dataset.clickIdConsent==='true'?{clickIds:{consent:true}}:undefined,
    analyticsConsent:analyticsConsent==='true',referralConsent:referralConsent==='true',sessionStorage:script.dataset.sessionStorage!=='false'
  },()=>import(chat))
}
