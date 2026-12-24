import {priceLabel} from './api.js'

export function deliveryControl(api,items,state,t,locale,submit,onConflict) {
  const box = document.createElement('div')
  box.className = 'delivery'
  const {pickup,zones} = state.policy
  const formats=state.commerce?.formats??[]
  const types=items.map(item=>formats.find(f=>item.productId===f.productId))
  const digital=types.every(Boolean),plan=types.find(type=>type?.interval)
  const allowCoupon=state.commerce?.coupons && !plan
  if(!allowCoupon)state.coupon=undefined
  const label = document.createElement('label')
  label.textContent = t.delivery
  const destination = document.createElement('select')
  destination.add(pickup ? new Option(t.pickup,'pickup') : new Option(t.country,''))
  const regions = new Intl.DisplayNames(locale,{type:'region'})
  for (const zone of zones) destination.add(new Option(regions.of(zone.country),zone.country))
  if (zones.some(z => z.country === state.destination)) destination.value = state.destination
  label.append(destination)
  if (!zones.length && pickup) label.textContent = t.pickup
  if(digital){
    destination.replaceChildren(new Option('','digital'))
    label.textContent=plan?t.subscription+' · '+new Intl.NumberFormat(locale,{style:'unit',unit:plan.interval,unitDisplay:'long'}).format(1):t.download
  }

  // Automatic tax needs a postal code only where the country alone does not decide the rate.
  const postal=document.createElement('input')
  postal.placeholder=t.postalCode
  postal.setAttribute('aria-label',t.postalCode)
  postal.autocomplete='postal-code'
  postal.maxLength=12
  postal.value=state.postalCode??''
  const needsPostal=()=>!!state.policy.automaticTax && ['US','CA','IN'].includes(destination.value)
  postal.hidden=!needsPostal()
  label.append(postal)
  const totals = document.createElement('div')
  totals.role = 'status'
  const review = document.createElement('button')
  review.className = 'primary'
  review.textContent = t.pay
  const retry = document.createElement('button')
  retry.textContent = t.retry
  box.append(label)
  const code=document.createElement('input'),apply=document.createElement('button')
  const suggestions=document.createElement('div')
  if(allowCoupon){
    const field=document.createElement('div')
    field.className='promo'
    code.placeholder=t.coupon
    code.setAttribute('aria-label',t.coupon)
    code.maxLength=48
    code.autocomplete='off'
    code.value=state.coupon??''
    code.oninput=()=>{
      ++revision
      review.disabled=true
      totals.replaceChildren()
      retry.hidden=true
    }
    code.onkeydown=e=>{if(e.key==='Enter' && !e.isComposing){e.preventDefault();apply.click()}}
    apply.textContent=t.applyCode
    apply.onclick=()=>update()
    field.append(code,apply)
    box.append(field)
    suggestions.className='promo-list'
    for(const promotion of state.commerce.promotions){
      if(promotion.eligible && !items.some(i=>promotion.eligible.includes(i.productId)))continue
      const use=document.createElement('button')
      use.textContent=promotion.code
      use.onclick=()=>{code.value=promotion.code;update()}
      suggestions.append(use)
    }
    if(suggestions.childElementCount)box.append(suggestions)
  }
  box.append(totals,review,retry)

  let revision = 0
  async function update() {
    const current = ++revision
    retry.hidden = true
    review.disabled = true
    totals.replaceChildren()
    const value = destination.value
    const coupon=code.value.trim()||undefined
    if (value !== state.destination || coupon!==state.coupon) state.requestId = undefined
    state.coupon=coupon
    state.destination = value
    postal.hidden=!needsPostal()
    const postalCode=needsPostal()?postal.value.trim():''
    if(postalCode!==(state.postalCode??''))state.requestId=undefined
    state.postalCode=postalCode
    if (!value || (needsPostal() && !postalCode)) return
    const delivery = digital?{method:'digital'}:value === 'pickup' ? {method:'pickup'} : {method:'ship',country:value,...(postalCode&&{postalCode})}
    totals.textContent = t.loading
    try {
      const quote = await api.quote({items,delivery,coupon})
      if (revision !== current || !box.isConnected) return
      if (state.total !== quote.total) state.requestId = undefined
      state.total = quote.total
      totals.replaceChildren()
      if(quote.eta){
        const display=new Intl.NumberFormat(locale,{style:'unit',unit:'day',unitDisplay:'long'})
        const {minDays,maxDays}=quote.eta
        const estimate=document.createElement('div')
        estimate.textContent=t.delivery+' · '+(minDays===maxDays?display.format(minDays):display.formatRange?.(minDays,maxDays)??display.format(minDays)+' / '+display.format(maxDays))
        totals.append(estimate)
      }
      for (const key of ['subtotal','discount','shipping','shippingDiscount','tax','total']) {
        if(digital && key==='shipping')continue
        const saving = key === 'discount' || key === 'shippingDiscount'
        if (saving && !(quote[key] > 0)) continue
        const row = document.createElement('div')
        row.className = 'row'
        const amount = document.createElement('span')
        amount.textContent = priceLabel({price:saving ? -quote[key] : quote[key],currency:quote.currency},locale)
        row.append(document.createTextNode(t[key]),amount)
        totals.append(row)
      }
      review.disabled = false
      review.onclick = async () => {
        review.disabled = destination.disabled = code.disabled = apply.disabled = true
        suggestions.inert=true
        state.requestId ??= crypto.randomUUID()
        try {
          await submit({items,delivery,coupon,expectedTotal:quote.total,requestId:state.requestId})
        } finally {
          review.disabled = destination.disabled = code.disabled = apply.disabled = false
          suggestions.inert=false
        }
      }
    } catch (error) {
      if (revision !== current || !box.isConnected) return
      if(coupon && [400,409].includes(error.status)){
        totals.textContent=t.couponError
        return
      }
      if (error.status === 409) {
        if (onConflict) return onConflict()
        totals.textContent = t.cartChanged
      } else totals.textContent = error.message
      retry.hidden = false
    }
  }
  retry.onclick = update
  destination.onchange = update
  postal.onchange = update
  update()
  return box
}
