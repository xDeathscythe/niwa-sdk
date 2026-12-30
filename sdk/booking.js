import {priceLabel} from './api.js'

export async function loadTimes(api,productId,select,locale,t,memberId) {
  const {slots,members,form} = await api.slots(productId,memberId)
  const formatter = new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'})
  select.replaceChildren(new Option(slots.length ? t.choose : t.none,''))
  for (const slot of slots) select.add(new Option(formatter.format(new Date(slot)),slot))
  return {slots,members,form}
}

// Only a free reservation on an invitation-enabled calendar adds a guest to Google Meet.
export function bookingNotice(commerce,item) {
  if(!item)return
  if(commerce?.bookingMeet===true)return item.price===0?'bookingMeet':undefined
  if(commerce?.bookingUpdates===true)return 'bookingUpdates'
}

// Both forms keep the submitted details in memory until the store reports a final status.
export function bookingStep({el,api,t,visit,locale,pin,commerce}, {fields,owner,time,email,next,service,update,lead,refresh,details}) {
  const updates=el('input')
  const label=el('label','','booking-updates')
  const controls = [...fields.children]
  updates.type='checkbox'
  function notice(){
    const mode=bookingNotice(commerce,service())
    updates.checked=false
    if(!mode)return label.remove()
    updates.required=mode==='bookingMeet'
    label.replaceChildren(updates,t[mode]||'')
    fields.append(label)
  }
  if(lead)fields.querySelector('select').addEventListener('change',notice)
  notice()
  let request, bookingId, orderId, confirmed, hold
  fields.oninput = ({target}) => {
    request = undefined
    if(updates.required && target!==updates)updates.checked=false
  }
  const summary = el('div','','booking')
  summary.role = 'status'
  const detail = el('div')
  const review = el('a',t.checkout + ' ↗')
  review.target = '_blank'
  review.rel = 'noopener noreferrer'

  function reset(message) {
    hold?.release()
    hold = request = bookingId = orderId = undefined
    time.value = ''
    next.textContent = service().price ? t.holdTime : t.confirm
    fields.replaceChildren(...controls)
    notice()
    if (message) {
      const notice = el('strong',message)
      notice.role = 'status'
      fields.prepend(notice)
    }
    time.focus()
  }
  return async () => {
    // A retry of a failed lead answer must not make a second appointment.
    if (confirmed) return confirmed
    const item = service()
    const mode = bookingNotice(commerce,item)
    if (mode === 'bookingMeet' && !updates.checked) return
    if (!request) {
      if (item.price > 0) {
        hold = pin(owner)
        const row = el('div','','row')
        row.append(el('strong',item.title),el('strong',priceLabel(item,locale)))
        summary.replaceChildren(row,el('span',time.selectedOptions[0].textContent),detail)
        detail.textContent = t.loading
        fields.replaceChildren(summary)
        next.textContent = t.checkPayment
      }
      request = {productId:item.id,slot:time.value,email:email.value,requestId:crypto.randomUUID(),
        ...details?.(),
        ...(mode==='bookingMeet' && updates.checked && {meetConsent:true}),
        expectedTotal:item.price || undefined,bookingUpdates:mode === 'bookingUpdates' && updates.checked,forLeadForm:!!lead,visitId:await visit()}
    }
    let result
    try {
      result = await api.book(request)
      if ((bookingId && bookingId !== result.id) || (result.checkout &&
          (item.currency !== result.checkout.currency || (orderId && orderId !== result.checkout.id))))
        throw new Error()
    } catch (error) {
      if (!bookingId && error.status === 409) {
        const changed=error.code==='booking_consent'
        reset(changed?t.bookingReview:error.message)
        const catalog=changed?await api.catalog():null
        if(catalog)commerce=catalog.commerce
        const current = catalog?catalog.products.find(p=>p.id===item.id):await api.product(item.id)
        if (current?.id !== item.id || current.kind !== 'service') throw error
        update(current)
        notice()
        next.textContent = current.price > 0 ? t.holdTime : t.confirm
        await refresh()
        return
      }
      if (!hold) throw error
      if (!bookingId && [400,403,404,422].includes(error.status)) {
        reset()
        throw error
      }
      detail.replaceChildren(el('p',t.paymentUnknown))
      return
    }
    if (result.status === 'expired' || result.status === 'cancelled')
      return reset(result.status === 'expired' ? t.holdExpired : t.bookingCancelled)
    if (result.status === 'pending_payment') {
      const checking = !!bookingId
      bookingId = result.id
      const {id,url,expiresAt} = result.checkout
      orderId = id
      const deadline = new Date(expiresAt)
      const until = el('time',t.heldUntil + ' ' + deadline.toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'}))
      until.dateTime = expiresAt
      review.href = url
      const hint = el('p',checking ? t.paymentPending : t.paymentHint)
      detail.replaceChildren(until,hint,review)
      hold.expireLink(review,hint,deadline)
      return
    }
    hold?.release()
    confirmed = result.id
    fields.replaceChildren(el('strong',t.booked))
    next.textContent = t.continue
    return confirmed
  }
}
