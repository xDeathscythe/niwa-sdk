import {inlineValidation} from './form-validation.js'

// The visitor types the address and gives the permission here. The assistant only opens the form.
export function productRequest({el,api,t,product,email:known=''}){
  const form=el('form'),email=el('input'),agree=el('input'),error=el('div')
  Object.assign(email,{type:'email',autocomplete:'email',required:true,maxLength:254,placeholder:t.email,value:known})
  email.setAttribute('aria-label',t.email)
  Object.assign(agree,{type:'checkbox',required:true})
  const label=el('label',t.agree,'booking-updates'),send=el('button',t.send,'primary')
  label.prepend(agree)
  send.type='submit'
  const valid=inlineValidation(form,error,t)
  form.append(el('strong',t.notify),el('div',product),email,label,error,send)
  form.onsubmit=async event=>{
    event.preventDefault()
    if(send.disabled || !valid())return
    send.disabled=true
    try{
      await api.askForProduct({product,email:email.value.trim(),consent:agree.checked})
      form.replaceChildren(el('strong',t.notified))
      form.onsubmit=e=>e.preventDefault()
    }catch(problem){
      send.disabled=false
      error.role='alert'
      error.textContent=problem.message
    }
  }
  return form
}
