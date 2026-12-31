import {inlineValidation} from './form-validation.js'
import {priceLabel} from './api.js'
import {bookingStep,loadTimes} from './booking.js'
import {labels as calendarLabels} from './native-scheduler-labels.js'

function appointment(context,q,fields,next,error) {
  const {api,products,t,locale,el,owner} = context
  const {service_ids:services=[],team_member_ids:allowed=[]}=q.appointment??{}
  const available = products.filter(p => p.kind === 'service' && p.stock > 0 && (!p.source || p.source === 'native') &&
    (!services.length || services.includes(p.id)))
  const service = el('select')
  service.required = true
  service.setAttribute('aria-label',t.service)
  service.add(new Option(t.service,''))
  for (const p of available)
    service.add(new Option(p.title + ' · ' + priceLabel(p,locale),p.id))
  const time = el('select')
  time.required = true
  time.setAttribute('aria-label',t.choose)
  const email = el('input')
  email.type = 'email'
  email.autocomplete = 'email'
  email.placeholder = t.email
  email.required = true
  email.setAttribute('aria-label',t.email)
  const copy=calendarLabels[new Intl.Locale(locale||'en').language]||calendarLabels.en
  const member=el('select'),extra=el('div')
  member.hidden=true
  member.setAttribute('aria-label',copy.teamMember)
  extra.hidden=true
  fields.append(service,member,time,email,extra)
  let read=()=>({})
  function questions(form){
    extra.replaceChildren()
    const items=[]
    if(form?.askName)items.push({id:'name',label:copy.name,type:'text',required:true,contact:true})
    if(form?.askPhone)items.push({id:'phone',label:copy.phone,type:'tel',required:true,contact:true})
    items.push(...form?.questions??[])
    if(form?.confirmWhatsApp)items.push({id:'whatsAppConfirmation',label:t.confirmWhatsApp,type:'checkbox',required:false,contact:true})
    extra.hidden=!items.length
    const controls=items.map(q=>{
      const label=el('label',q.label)
      const control=el(['select','textarea'].includes(q.type)?q.type:'input')
      if(q.type==='select'){
        control.add(new Option(copy.chooseOption,''))
        for(const value of q.options)control.add(new Option(value,value))
      }else if(q.type!=='textarea')control.type=q.type
      if(q.type==='text'||q.type==='textarea')control.maxLength=q.contact?100:q.type==='text'?1000:4000
      control.required=q.required
      label.append(control)
      extra.append(label)
      return {q,control}
    })
    if(form?.confirmWhatsApp){
      const confirmation=controls.at(-1).control
      controls.find(({q})=>q.contact&&q.id==='phone').control.addEventListener('input',()=>{confirmation.checked=false})
    }
    read=()=>{
      const result=member.value?{memberId:member.value}:{}
      for(const {q,control} of controls){
        const values=q.contact?result:(result.answers??=Object.create(null))
        values[q.id]=q.type==='checkbox'?control.checked:control.value.trim()
      }
      if(result.whatsAppConfirmation)result.bookingLocale=locale||'en'
      return result
    }
  }
  next.textContent = t.confirm
  time.disabled = next.disabled = true
  const selected = () => available.find(p => p.id === service.value)
  if (available.length === 0) error.textContent = t.none
  const refresh = async () => {
    error.textContent = ''
    time.disabled = next.disabled = true
    time.replaceChildren()
    next.textContent = selected()?.price > 0 ? t.holdTime : t.confirm
    if (!service.value) return
    service.disabled = member.disabled = true
    try {
      const picked=member.value||allowed[0]
      const {slots,members=[],form} = await loadTimes(api,service.value,time,locale,t,picked)
      const eligible=allowed.length?members.filter(m=>allowed.includes(m.id)):members
      member.replaceChildren()
      if(!allowed.length)member.add(new Option(copy.anyAvailable,''))
      for(const m of eligible)member.add(new Option(m.name,m.id,false,m.id===picked))
      member.hidden=!eligible.length
      if(allowed.length && !eligible.length){
        time.replaceChildren(new Option(t.none,''))
        return
      }
      if(member.value!==(picked??''))return await refresh()
      questions(form)
      time.disabled = next.disabled = !slots.length
    } catch (e) {
      service.value = ''
      error.textContent = e.message
    } finally { service.disabled = member.disabled = false }
  }
  member.onchange=refresh
  service.onchange=()=>{member.replaceChildren();member.hidden=true;questions();return refresh()}
  return bookingStep(context,{fields,owner,time,email,next,service:selected,lead:true,refresh,details:()=>read(),update:current => {
    available[available.indexOf(selected())] = current
    service.selectedOptions[0].textContent = current.title + ' · ' + priceLabel(current,locale)
  }})
}

function questionFields(context,q,fields,next,error) {
  const {el} = context
  if (q.type === 'appointment') return appointment(context,q,fields,next,error)
  if (q.type === 'choice_single' || q.type === 'choice_multi') {
    const multi = q.type === 'choice_multi'
    for (const {value,label} of q.options) {
      const choice = el('input')
      choice.name = 'answer'
      choice.value = value
      choice.type = multi ? 'checkbox' : 'radio'
      choice.required = !multi && Boolean(q.required)
      const row = el('label',label)
      row.prepend(choice)
      fields.append(row)
    }
    return () => {
      const values = [...fields.querySelectorAll(':checked')].map(input => input.value)
      return multi ? values : values[0] || ''
    }
  }
  const answer = el(q.type === 'textarea' ? 'textarea' : 'input')
  answer.maxLength = 4000
  if (q.type === 'email' || q.type === 'phone') {
    answer.type = q.type === 'phone' ? 'tel' : 'email'
    answer.autocomplete = answer.type
  }
  // A text control with a decimal keyboard preserves localized digits and decimal commas.
  if (q.type === 'number') answer.inputMode = 'decimal'
  answer.required = Boolean(q.required)
  answer.placeholder = q.placeholder || ''
  answer.setAttribute('aria-label',q.label)
  fields.append(answer)
  return () => answer.value.trim()
}

export function leadForm(context) {
  const {api,el,t,config,locale} = context
  const box = el('section','','lead ' + (config.mode === 'chat' ? 'dialogue' : 'card'))
  box.setAttribute('aria-label',t.contact)
  const heading = el('div','','row')
  const progress = el('strong',t.contact)
  progress.setAttribute('aria-live','polite')
  const close = el('button','×')
  close.setAttribute('aria-label',t.close)
  close.onclick = context.close || (() => box.remove())
  heading.append(progress,close)
  const form = el('form')
  const fields = el('fieldset')
  const next = el('button',t.continue,'primary')
  const skip = el('button',t.skip)
  skip.type = 'submit'
  skip.formNoValidate = true
  skip.hidden = true
  const error = el('div')
  const validate = inlineValidation(form,error,t)
  form.append(fields,error,next,skip)
  box.append(heading,form)
  const consent = el('input')
  consent.type = 'checkbox'
  consent.required = true
  const label = el('label',t.leadConsent)
  label.prepend(consent)
  fields.append(label)
  let current, read

  function finish() {
    const thanks = el('div',config.completion_text || t.leadDone,'bubble')
    thanks.role = 'status'
    form.replaceWith(thanks)
    progress.textContent = t.contact
    const src = config.completion_media_url
    if (src && URL.canParse(src) && new URL(src).protocol === 'https:') {
      const video = config.completion_media_type === 'video'
      const media = el(video ? 'video' : 'img')
      if (video) { media.controls = true; media.preload = 'none' }
      else { media.alt = ''; media.referrerPolicy = 'no-referrer' }
      media.src = src
      box.append(media)
    }
    if (box.isConnected) close.focus()
  }

  function draw(result) {
    if (result.completed) return finish()
    current = result.question
    if (!current) {
      fields.replaceChildren(label)
      skip.hidden = true
      next.textContent = t.retry
      return
    }
    const step = result.progress
    progress.textContent = step?.total ? t.contact + ' · ' + (step.current + 1) + ' / ' + step.total : t.contact
    fields.replaceChildren(el('legend',current.label))
    next.textContent = t.continue
    skip.hidden = Boolean(current.required)
    read = questionFields({...context,owner:box},current,fields,next,error)
    if (box.isConnected) fields.querySelector('input,textarea,select')?.focus()
  }

  form.onsubmit = async event => {
    event.preventDefault()
    if (form.getAttribute('aria-busy') === 'true') return
    const skipping = event.submitter === skip
    if (skipping) {
      if (!current || current.required || skip.hidden || !skip.getClientRects().length) return
    } else if (next.disabled || !validate(current?.type === 'choice_multi' && current.required)) return
    if (!consent.checked) return
    const input = {locale:String(locale),consent:consent.checked}
    form.setAttribute('aria-busy','true')
    fields.disabled = next.disabled = skip.disabled = true
    error.textContent = ''
    let result,answer
    try {
      if (!current) result = await api.leadStart(input)
      else {
        answer = skipping ? '' : await read()
        if (answer === undefined) return
        if (!skipping && current.type === 'appointment') skip.hidden = true
        result = await api.leadAnswer({...input,questionId:current.id,answer})
      }
    } catch (e) {
      error.textContent = e.message
      return
    } finally {
      form.removeAttribute('aria-busy')
      fields.disabled = next.disabled = skip.disabled = false
    }
    if (result.error) {
      if (result.question && result.question.id !== current?.id) draw(result)
      error.textContent = result.error
      return
    }
    if (current && config.mode === 'chat') {
      const question = el('div',current.label,'bubble')
      const response = skipping ? t.skip : current.type === 'appointment' ? t.booked :
        current.type === 'email' || current.type === 'phone' ? '✓' :
        current.type === 'choice_multi' || current.type === 'choice_single'
          ? current.options.filter(o=>[answer].flat().includes(o.value)).map(o=>o.label).join(', ')
          : answer
      form.before(question,el('div',response || t.skip,'you'))
    }
    draw(result)
  }
  return box
}
