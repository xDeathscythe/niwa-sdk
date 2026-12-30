import {createNiwa} from './api.js'
import {cost} from './chat-cards.js'
import {labels} from './labels.js'
import {bookingNotice} from './booking.js'

const emailConsent={
  "en": "Use my email for this appointment.",
  "sr": "Saglasan sam da se moj imejl koristi za ovaj termin.",
  "hr": "Dopuštam upotrebu svoje adrese e-pošte za ovaj termin.",
  "bs": "Pristajem da se moj e-mail koristi za ovaj termin.",
  "mk": "Се согласувам мојата е-пошта да се користи за овој термин.",
  "sl": "Dovoljujem uporabo svojega e-poštnega naslova za ta termin.",
  "de": "Meine E-Mail-Adresse darf für diesen Termin verwendet werden.",
  "fr": "J’accepte que mon adresse e-mail soit utilisée pour ce rendez-vous.",
  "es": "Acepto que se use mi correo electrónico para esta cita.",
  "pt": "Autorizo o uso do meu e-mail para este agendamento.",
  "it": "Autorizzo l’uso della mia email per questo appuntamento.",
  "ro": "Sunt de acord ca adresa mea de e-mail să fie folosită pentru această programare.",
  "pl": "Zgadzam się na użycie mojego adresu e-mail do obsługi tej wizyty.",
  "hu": "Hozzájárulok az e-mail-címem használatához ehhez a foglaláshoz.",
  "ru": "Разрешаю использовать мою электронную почту для этой записи.",
  "zh": "我同意将我的电子邮箱用于此次预约。"
}

// The site owner supplies the trusted SDK origin. A card or agent message can never change it.
export function directBookings({base,store,productId,locale,lang,api,visit,shop}) {
  const copy=Object.hasOwn(labels,lang)?labels[lang]:labels.en
  let request, receipt, checkout, summary, currency

  function client(){
    if(!base || new URL(base).origin!==base)throw Error('Set the Niwa booking origin')
    return api??=createNiwa({base,store,analyticsConsent:false})
  }
  async function calendar(memberId) {
    const api=client()
    const data=await api.catalog()
    const offer=data.products.find(row=>row.id===productId)
    if(data.store?.id!==store || !shop && new URL(data.store.url).origin!==location.origin ||
      offer?.storeId!==store || offer.kind!=='service' || offer.source!=='native' ||
      !Number.isInteger(offer.durationMinutes) || offer.durationMinutes<5 || offer.durationMinutes>1440 ||
      !Number.isSafeInteger(offer.price) || offer.price<0 || offer.currency!==data.store.currency)
      throw Error('Invalid appointment service')
    const {slots,members,form}=await api.slots(productId,memberId)
    return {offer,slots,members,form,notice:bookingNotice(data.commerce,offer),name:offer.title+' · '+cost(offer,locale,copy)}
  }

  function begin(view,email,{confirm,updates,whatsapp,...answers}={},name,phone) {
    const {slot,offer}=view.approval
    currency=offer.currency
    summary=view.content.querySelector('.niwa-scheduler__appointment-context').textContent
    request={productId,slot,email,expectedTotal:offer.price,requestId:crypto.randomUUID(),
      ...(whatsapp===true&&{whatsAppConfirmation:true,bookingLocale:locale}),
      ...(view.teamId&&{memberId:view.teamId}),...(name&&{name}),...(phone&&{phone}),...(Object.keys(answers).length&&{answers}),
      ...(view.approval.notice==='bookingMeet' && confirm===true && {meetConsent:true}),
      ...(view.approval.notice==='bookingUpdates' && updates===true && {bookingUpdates:true})}
  }

  // Every status check uses the same immutable request. A lost reply cannot start a second hold.
  async function submit() {
    const {slot,expectedTotal}=request
    let result
    try{
      const current=request
      // The visitor may allow the referral after the calendar has opened.
      const visitId=await visit?.()
      if(current!==request)throw Error('Booking closed')
      result=await client().book({...current,visitId})
      if(current!==request)throw Error('Booking closed')
    }catch(error){
      if(!receipt && [400,404,409,422,429].includes(error.status))reset()
      throw error
    }
    if(receipt && receipt!==result.id)throw Error('Mismatched appointment')
    if(result.status==='pending_payment'){
      if(!expectedTotal || result.checkout.currency!==currency ||
         checkout && checkout.id!==result.checkout.id)throw Error('Mismatched checkout')
      receipt=result.id
      checkout=result.checkout
      return result
    }
    reset()
    return {status:result.status,bookingId:result.id,slot}
  }

  function reset(){
    request=receipt=checkout=summary=currency=undefined
  }

  function show(view,recheck,unknown=!checkout) {
    const section=document.createElement('section')
    section.className='niwa-scheduler__step niwa-scheduler__step--payment niwa-scheduler__contact'
    const add=(tag,text)=>{
      const el=document.createElement(tag)
      el.textContent=text
      section.append(el)
      return el
    }
    add('strong',summary)
    const hint=add('p',unknown ? copy.paymentUnknown : copy.paymentPending)
    hint.setAttribute('role','status')
    if(checkout?.status==='pending' && Date.parse(checkout.expiresAt)>Date.now()){
      hint.textContent=copy.paymentHint
      add('span',copy.heldUntil+' '+new Date(checkout.expiresAt).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'}))
      const link=add('a',copy.checkout+' ↗')
      link.href=checkout.url+'?lang='+encodeURIComponent(locale)
      link.target='_blank'
      link.rel='noopener noreferrer'
      link.className='niwa-scheduler__primary'
      setTimeout(()=>link.remove(),Date.parse(checkout.expiresAt)-Date.now())
    }
    const button=add('button',checkout ? copy.checkPayment : copy.retry)
    button.type='button'
    button.className='niwa-scheduler__primary'
    button.addEventListener('click',recheck)
    view._swapStep('payment',section)
    view.root.classList.remove('niwa-scheduler--initializing')
    view._setBusy(false,'')
  }
  return {copy,consent:Object.hasOwn(emailConsent,lang)?emailConsent[lang]:emailConsent.en,calendar,begin,submit,show,reset,get pending(){return Boolean(request)}}
}
