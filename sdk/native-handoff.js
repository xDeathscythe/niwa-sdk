import {labels} from './labels.js'

export function nativeHandoff({host,native,api,locale,signal,onActivity,resume}) {
  const lang=String(locale).toLowerCase().split('-')[0]
  const copy=Object.hasOwn(labels,lang)?labels[lang]:labels.en
  const log=host.querySelector('.niwa-morph__body, .niwa-center__body, .niwa-shortcode__body')
  const status=document.createElement('span')
  status.setAttribute('role','status')
  status.className='niwa-message__time'
  status.style.margin='0'
  status.style.textAlign='center'
  host.querySelector('.niwa-morph__close, .niwa-center__close, .niwa-shortcode__body').before(status)
  let timer,cursor=resume?.cursor??0,generation=0,started=!!resume?.staff,pending=false,state=''
  const visible=()=>!signal.aborted && !document.hidden && !host.hidden && host.isConnected && native.MorphController.isOpen()
  function show(text) {
    onActivity?.(Boolean(state))
    if(status.textContent!==text)status.textContent=text
  }
  function receive({human,waiting,replies,cursor:next}) {
    const atEnd=replies.length && log.scrollHeight-log.scrollTop-log.clientHeight<56
    const previous=cursor
    for(const {id,text} of replies){
      if(!Number.isSafeInteger(id)||id<=cursor||typeof text!=='string'||!text)continue
      // The original person renderer writes textContent and uses its inline staff icon.
      native.MessageRenderer.addMessage(text,'bot',{source:'person',from:copy.human,skipScroll:true})
      cursor=id
    }
    if(atEnd && cursor>previous)log.scrollTop=log.scrollHeight
    if(Number.isSafeInteger(next))cursor=Math.max(cursor,next)
    state=human?'human':waiting?'waiting':''
    show(state?copy[state]:'')
    if(state)host.querySelector('[data-code="sdk-handoff"]')?.remove()
  }
  function schedule() {
    clearTimeout(timer)
    if(started && !pending && visible())timer=setTimeout(update,3000)
  }
  async function update(request=false) {
    if(!visible() || (request && state))return
    clearTimeout(timer)
    const id=++generation
    pending=true
    if(request){
      state='waiting'
      show(copy.loading)
    }
    try{
      const result=await (request?api.handoff(cursor):api.replies(cursor))
      if(id===generation && visible())receive(result)
    }catch{
      if(id!==generation||!visible())return
      if(request)state=''
      show(request?copy.retry:copy.retrying)
    }finally{
      if(id===generation){
        pending=false
        schedule()
      }
    }
  }
  function visibility(event) {
    if(event.detail?.id && event.detail.id!==host.querySelector('.niwa-morph, .niwa-center, .niwa-shortcode').id)return
    ++generation
    pending=false
    clearTimeout(timer)
    if(started && visible())void update()
  }
  window.addEventListener('niwa:morph:open',visibility,{signal})
  window.addEventListener('niwa:morph:close',visibility,{signal})
  document.addEventListener('visibilitychange',visibility,{signal})
  signal.addEventListener('abort',visibility,{once:true})
  if(started && visible())void update()
  return {
    get cursor(){return cursor},
    get active(){return Boolean(state)},
    request(){
      started=true
      return update(true)
    },
    sent(human,waiting){
      if(signal.aborted)return
      started=true
      if(human || waiting){
        ++generation
        pending=false
        state=human?'human':'waiting'
        show(copy[state])
      }
      schedule()
    }
  }
}
