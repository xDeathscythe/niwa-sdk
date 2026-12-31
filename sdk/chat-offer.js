import {el} from './chat-panel.js'
import {canBackorder} from './availability.js'
import {inlineValidation} from './form-validation.js'
import {labels} from './native-scheduler-labels.js'
import {toMinor} from './currency.js'

function actions(...buttons){
  const row=el('div','','actions')
  row.append(...buttons)
  return row
}

// The same explicit permission for the chat gate and for a requested code. Never put contact details in chat history.
export function contactFields({t,locale,fields={},submit}){
  const words=labels[locale.split('-')[0]]||labels.en
  const form=el('form'),error=el('div'),send=el('button',t.continue,'primary')
  function field(key,type,label,autocomplete,maxLength){
    const input=el('input')
    Object.assign(input,{name:key,type,placeholder:label,autocomplete,maxLength,required:true})
    input.setAttribute('aria-label',label)
    form.append(input)
    return input
  }
  const prompt=el('p',fields.prompt||'')
  form.append(prompt)
  if(fields.name){
    const name=field('name','text',words.name,'name',60)
    name.oninput=()=>{prompt.textContent=fields.prompt?.replaceAll('{name}',name.value.trim())||''}
    name.oninput()
  }
  field('email','email',t.email,'email',191)
  if(fields.phone)field('phone','tel',words.phone,'tel',20)
  const label=el('label',fields.permission||t.leadConsent)
  const consent=el('input')
  Object.assign(consent,{type:'checkbox',required:true})
  label.prepend(consent)
  send.type='submit'
  form.append(label,error,actions(send))
  const valid=inlineValidation(form,error,t)
  form.onsubmit=async event=>{
    event.preventDefault()
    if(send.disabled || !valid())return
    send.disabled=true
    try{await submit({...Object.fromEntries(new FormData(form)),consent:consent.checked})}
    catch(reason){error.textContent=reason.message||t.retry}
    finally{send.disabled=false}
  }
  return form
}

export function cartEligible(settings,items,{products,store,commerce}){
  if(!settings?.enabled || !items.length)return false
  let count=0,total=0
  for(const {productId,quantity} of items){
    const p=products.find(row=>row.id===productId)
    if(!p || p.source!=='native' || p.kind!=='product' || p.stock<quantity && !canBackorder(p) ||
        commerce?.formats?.some(f=>f.productId===productId && f.interval))return false
    count+=quantity
    total+=quantity*p.price
  }
  return count>=settings.cart_threshold && total>=toMinor(settings.minimum||0,store.currency)
}

export function chatOffer({workspace,cart,t,locale,cards,button,alive,ready,signal}){
  const settings=workspace.widget.offer
  if(!settings || !cart || workspace.checking && !workspace.preview)return
  const {api}=workspace
  let active,until=0,timer,queued
  const eligible=()=>!cart.applied && !api.savedCartActive && cartEligible(settings,cart.items(),workspace.catalog)
  function close(){
    active?.view.remove()
    active=undefined
    queued=undefined
    until=Date.now()+settings.session_cooldown
  }
  function show(mini=false,text=settings.message){
    if(!alive() || !text || active || Date.now()<until || api.savedCartActive || !mini && !eligible())return
    if(!ready()){queued={mini,text};return}
    queued=undefined
    const item={mini,id:crypto.randomUUID(),pending:false}
    item.view=cards.show('offer',el('p',text),actions(button(t.applyCode,()=>accept(item),'primary'),button(t.no,close)))
    active=item
  }
  async function accept(item){
    if(!item || item!==active || item.pending)return
    if(workspace.preview){
      close()
      cards.show('discount',el('strong',t.coupon+' · PREVIEW'))
      return
    }
    const issue=async fields=>{
      if(item!==active || item.pending || !item.mini && !eligible())return close()
      item.pending=true
      try{
        const result=await api.coupon({requestId:item.id,items:cart.items(),mini:item.mini,locale,...fields})
        if(!alive() || active!==item)return
        close()
        cart.coupon(result)
        cards.show('discount',el('p',result.message),el('strong',result.code),actions(button(t.cart,()=>cart.view(),'primary')))
      }finally{item.pending=false}
    }
    if(!settings.email_hunt_enabled)return issue()
    item.form=contactFields({t,locale,fields:{prompt:settings.email_hunt_prompt,permission:t.couponConsent},submit:issue})
    item.view=cards.show('offer',item.form,actions(button(t.no,close)))
    item.form.querySelector('input').focus({preventScroll:true})
  }
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
  return {
    show,
    resume(){if(queued)show(queued.mini,queued.text)},
    changed(){
      clearTimeout(timer)
      if(!eligible()){
        if(active && !active.mini && !active.pending)close()
        if(!queued?.mini)queued=undefined
        return
      }
      timer=setTimeout(()=>show(),350)
    },
    async answer(message){
      const item=active
      if(!item || item.form || item.pending || message.length>500)return
      const response=await api.offerAnswer(message,locale).catch(()=>null)
      if(active!==item || !alive())return
      if(response?.intent==='yes'){
        try{await accept(item);return {message:''}}
        catch{return {message:t.couponError}}
      }
      if(response?.intent==='no'){close();return {message:''}}
      if(settings.clarify_message && !item.clarified){
        item.clarified=true
        return {message:settings.clarify_message}
      }
    }
  }
}
