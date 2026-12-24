import {labels} from './labels.js'

let sequence = 0

// Keep the browser's constraint checks, but show the first error in the widget's language.
function problem(field) {
  const valid = field.checkValidity()
  const value = field.value.trim()
  if (field.type === 'checkbox') return !valid && 'consentRequired'
  if (field.type === 'radio' || field.tagName === 'SELECT') return !valid && 'choiceRequired'
  if (!value) return (field.required || !valid) && 'required'
  if (field.type === 'email')
    return (!valid || value.length > 254 || !/^[^@]{1,64}@[^@]+\.[^.@]{2,}$/.test(value)) && 'invalidEmail'
  if (field.type === 'tel')
    return (!valid || !/^\+?[\p{Nd}()\s-]{6,20}$/u.test(value) || !/\p{Nd}/u.test(value)) && 'invalidPhone'
  // Match the lead form's decimal keyboard, including non-ASCII digits and decimal commas.
  if (field.inputMode === 'decimal')
    return (!valid || !/^[+-]?(?:(?:\p{Nd}+(?:\.\p{Nd}*)?|\.\p{Nd}+)(?:e[+-]?\p{Nd}+)?|\p{Nd}*,\p{Nd}+)$/iu.test(value)) && 'invalidNumber'
  return !valid && 'required'
}

export function inlineValidation(form,error,t) {
  form.noValidate = true
  error.role = 'alert'
  error.id = 'niwa-error-' + ++sequence
  let marked
  function clear() {
    if (!marked) return
    marked.removeAttribute('aria-invalid')
    marked.removeAttribute('aria-describedby')
    marked = undefined
    error.textContent = ''
  }
  form.addEventListener('input',clear)
  form.addEventListener('invalid',event => event.preventDefault(),true)
  return (requiredGroup = false) => {
    clear()
    const needsChoice = requiredGroup && !form.querySelector(':checked')
    for (const field of form.elements) {
      if (!field.willValidate) continue
      const key = needsChoice ? 'choiceRequired' : problem(field)
      if (!key) continue
      marked = field
      field.setAttribute('aria-invalid','true')
      field.setAttribute('aria-describedby',error.id)
      error.textContent = t[key] || labels.en[key]
      field.focus()
      return false
    }
    return true
  }
}
