import {inlineValidation} from './form-validation.js'

export function reminderControl({el,api,settings,t,content,save,stop,retry}) {
  const channels = settings?.channels?.filter(name => name === 'email' || name === 'whatsapp')
  const testId=settings?.localOnly===false && settings.testId
  if (!api.savedCartActive && !(content && (settings?.localOnly===true || testId) && channels?.length)) return
  const box = el('div','','reminder')
  if (api.savedCartActive) {
    const cancel = el('button',t.stopReminders)
    cancel.type = 'button'
    cancel.onclick = stop
    if (retry) {
      const again = el('button',t.retry)
      again.type = 'button'
      again.onclick = retry
      box.append(el('p',t.reminderError),again)
    } else {
      const state = el('span',t.cartSaved)
      state.role = 'status'
      box.append(state)
    }
    box.append(cancel)
    return box
  }

  const details = el('details')
  const form = el('form')
  const channel = el('select')
  const address = el('input')
  const consent = el('input')
  consent.type = 'checkbox'
  consent.required = true
  channel.add(new Option(t.channel,''))
  for (const name of channels) channel.add(new Option(name === 'whatsapp' ? 'WhatsApp' : t.email,name))
  channel.setAttribute('aria-label',t.channel)
  channel.required = true
  address.required = true
  channel.onchange = () => {
    address.value = ''
    consent.checked = false
    address.hidden = address.disabled = !channel.value
    address.type = channel.value === 'whatsapp' ? 'tel' : 'email'
    address.maxLength = channel.value === 'whatsapp' ? 16 : 191
    if (channel.value === 'whatsapp') address.pattern = '[+]?[1-9][0-9]{6,14}'
    else address.removeAttribute('pattern')
    address.autocomplete = address.type
    address.placeholder = channel.value === 'whatsapp' ? 'WhatsApp (+…)' : t.email
    address.setAttribute('aria-label',address.placeholder)
  }
  if (channels.length === 1) channel.value = channels[0]
  else form.append(channel)
  channel.onchange()
  const label = el('label',t.reminderConsent)
  label.prepend(consent)
  const submit = el('button',t.saveCart,'primary')
  submit.type = 'submit'
  const error = el('div')
  const validate = inlineValidation(form,error,t)
  form.append(el('p',testId?t.stopAnyTime:t.localReminder),address,label,error,submit)
  form.onsubmit = async event => {
    event.preventDefault()
    if (submit.disabled || !validate() || !consent.checked || !channel.value || !address.value.trim()) return
    submit.disabled = true
    const field = channel.value === 'whatsapp' ? 'phone' : 'email'
    try { await save({[field]:address.value.trim(),consent:consent.checked,...(testId && {testId})}) }
    finally { submit.disabled = false }
  }
  details.append(el('summary',t.saveCart),form)
  box.append(details)
  return box
}
