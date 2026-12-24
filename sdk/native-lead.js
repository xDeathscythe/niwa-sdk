import {labels} from './labels.js'
import {leadForm} from './lead-form.js'
import {leadStyle} from './native-lead-style.js'
import {styleSheet} from './style-sheet.js'

function el(tag,text,cls){
  const node=document.createElement(tag)
  if(text)node.textContent=text
  if(cls)node.className=cls
  return node
}

// The native renderer owns the transcript. The form stays outside its history and text inputs.
export function nativeLead({workspace,host,locale,signal,style,isOpen,copy}){
  const config=workspace?.presentation?.leadForm
  if(workspace?.checking || config?.enabled!==true)return
  const lang=locale.toLowerCase().split('-')[0]
  const t=copy?{...copy}:{...(Object.hasOwn(labels,lang)?labels[lang]:labels.en)}
  if(!copy && lang==='sr'){
    t.leadConsent='Pristajem da tim sačuva svaki odgovor koji pošaljem i da me kontaktira.'
    t.leadDone='Tim je primio vaše odgovore.'
  }else if(!copy && lang==='en'){
    t.leadConsent='The team can save each answer as I send it and contact me about my request.'
    t.leadDone='The team received your answers.'
  }
  const log=host.querySelector('[role=log]')
  let wrapper,form,timer,invitation,staff=false,answered=false
  const allowed=()=>!staff && workspace.toolsVisible()
  const active=()=>!!wrapper?.isConnected && allowed()
  function close(){
    clearTimeout(invitation)
    wrapper?.remove()
  }
  // Invitations show only the local consent step. A dismissed form stays closed until requested.
  function invite(delay=0){
    clearTimeout(invitation)
    if(wrapper || !allowed())return
    invitation=setTimeout(()=>{
      if(wrapper || document.hidden || !isOpen() || host.querySelector('textarea')?.value.trim())return
      if(host.querySelector('.niwa-product-tile,.niwa-product-focus,.is-scheduler-open,.niwa-attention-bubble') ||
        document.querySelector('.niwa-booking-overlay'))return
      open(false)
    },delay)
  }
  window.addEventListener('niwa:morph:opened',()=>{
    if(config.trigger==='immediate')invite()
    if(config.trigger==='after_delay')invite(config.trigger_delay_ms)
  },{signal})
  function reply(requested,occupied){
    if(!occupied && (requested || (!answered && config.trigger==='after_first_user_msg')))invite()
    answered=true
  }
  function update(){
    const visible=allowed()
    host.toggleAttribute('data-niwa-contact',visible)
    if(!visible)close()
  }
  style.textContent+=('.niwa-widget:not([data-niwa-contact]) [data-code="sdk-contact"]{display:none!important}')
  workspace.onPageChange(update)
  window.addEventListener('niwa:morph:close',close,{signal})
  signal.addEventListener('abort',()=>{clearTimeout(timer);close()},{once:true})

  // A detached draft can be reopened during this mount. It never submits in the background.
  const guard=method=>input=>{
    if(!active())throw Error(t.retry)
    return workspace.api[method](input)
  }
  function pin(){
    wrapper.toggleAttribute('data-hold',true)
    return {
      expireLink(link,hint,deadline){
        clearTimeout(timer)
        const delay=deadline-Date.now()
        link.hidden=hint.hidden=delay<=0
        if(delay>0)timer=setTimeout(()=>{link.hidden=hint.hidden=true},delay)
      },
      release(){clearTimeout(timer);wrapper.removeAttribute('data-hold')}
    }
  }
  function open(manual=true){
    if(!allowed() || !isOpen() || !log)return
    if(!wrapper){
      wrapper=el('div')
      wrapper.dataset.niwaLead=''
      wrapper.setAttribute('data-clarity-mask','true')
      const api={...workspace.api,leadStart:guard('leadStart'),leadAnswer:guard('leadAnswer'),book:guard('book')}
      form=leadForm({...workspace.catalog,api,config,t,locale:locale==='sr'?'sr-Latn':locale,el,pin,visit:()=>workspace.visit,
        close:()=>{close();host.querySelector('[data-code="sdk-contact"]')?.focus()}})
      const root=wrapper.attachShadow({mode:'open'})
      styleSheet(root,leadStyle)
      root.append(form)
    }
    log.append(wrapper)
    log.scrollTop=log.scrollHeight
    if(manual)form.querySelector('input:not(:disabled),textarea,select:not(:disabled),button.primary')?.focus({preventScroll:true})
  }
  return {label:t.contact,open,close,update,reply,onActivity(value){staff=value;update()}}
}
