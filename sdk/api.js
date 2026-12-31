import {money} from './currency.js'
import {pageTests} from './experiments.js'
import {sendChat} from './chat-stream.js'
import {languageTag} from './language-tag.js'

export function endpoint({base, store}) {
  const url = new URL(base)
  const dev = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if ((!dev && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash || url.pathname !== '/')
    throw new TypeError('Use an HTTPS origin or a local development server')
  if (typeof store !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(store))
    throw new TypeError('Invalid store identifier')
  return url.origin + '/api/stores/' + store
}

function cartInput({items,delivery,coupon}) {
  const payload = {items:items.map(({productId,quantity}) => ({productId,quantity}))}
  if(coupon!==undefined){
    if(typeof coupon!=='string' || !coupon.trim() || coupon.length>48)throw new TypeError('Invalid promo code')
    payload.coupon=coupon.trim()
  }
  if (delivery !== undefined) {
    if (delivery?.method === 'pickup'||delivery?.method==='digital') payload.delivery = {method:delivery.method}
    else if (delivery?.method === 'ship' && typeof delivery.country === 'string' && /^[A-Z]{2}$/.test(delivery.country))
      payload.delivery = {method:'ship',country:delivery.country}
    else throw new TypeError('Choose a valid delivery method')
  }
  return payload
}

export function createNiwa(options,visible=()=>true) {
  const root = endpoint(options)
  const session = options.session ?? crypto.randomUUID()
  const link = options.analyticsConsent === true ? {session,analyticsConsent:true} : undefined
  let measurementSent=false,withdrawn=false
  async function withdrawMeasurement(){
    withdrawn=true
    if(measurementSent){
      const result=await request('/measurement-stop',{session})
      if(!result.revoked)throw Error('Withdrawal was not confirmed')
      measurementSent=false
    }
  }
  async function request(path, body, signal) {
    if(options.preview && body && path!=='/conversion-preview')throw Error('Preview')
    const timeout = AbortSignal.timeout(path === '/voice-turn' ? 120000 : path === '/voice-start' ? 40000 : ['/chat','/lead-answer','/ask'].includes(path) ? 60000 : 20000)
    const response = await fetch(root + path, {
      mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      cache: 'no-store', keepalive:path === '/voice-end' || path === '/measurement-stop' || path === '/events' && body.type === 'product_checkout_click',
      signal:signal && AbortSignal.any ? AbortSignal.any([timeout,signal]) : signal || timeout,
      ...body && {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)}
    })
    const data = await response.json()
    if (!response.ok) throw Object.assign(new Error(data.error || 'Niwa request failed (' + response.status + ')'),
      {status:response.status,...(path==='/book' && data.code==='booking_consent' && {code:data.code})})
    return data
  }
  const tests=pageTests(root,options.analyticsConsent,request)
  function leadRequest(action,{consent,locale},fields) {
    if (consent !== true) throw new Error('Contact consent required')
    return request(action,{session,locale,consent,...fields})
  }
  // Snapshot each edit before queuing it. A failed request must not block a later stop.
  let active = false, pending = Promise.resolve()
  function reminder(action,fields) {
    const operation = pending.then(async () => {
      if (action === '/cart-update' && !active) throw new Error('Cart is not saved')
      const result = await request(action,{session,...fields})
      if (action === '/cart-restore') {
        if (!Array.isArray(result.items) || !result.items.length || !(Date.parse(result.expiresAt) > Date.now()))
          throw new Error('Cart unavailable')
        active = true
      } else {
        if (result.saved !== Boolean(fields.items?.length)) throw new Error('Cart change was not confirmed')
        active = result.saved
      }
      return result
    })
    pending = operation.catch(() => {})
    return operation
  }
  async function price(path,body) {
    await pending
    return request(path, active ? {...body,recoverySession:session} : body)
  }
  return {
    catalog: () => request(''),
    preview: nonce=>request('/conversion-preview',{nonce}),
    enterPage: tests.enterPage,
    slotTests: tests.slot,
    product: id => request('/products/' + encodeURIComponent(id)),
    related: id => request('/products/' + encodeURIComponent(id) + '/related'),
    askMerchant: ({productIds,question}) => request('/ask',{productIds,question}),
    topic: topic => request('/chat',{topic,session}),
    chat: (message, productId, turn) => options.preview?Promise.resolve({reply:'Preview',products:[]}):turn
      ? sendChat(root+'/chat',{message,session,productId,client:turn.client},turn)
      : request('/chat', {message, session, productId}),
    get session() { return session },
    capture: fields=>leadRequest('/capture',fields,fields),
    productPrompt: (productId,locale)=>request('/product-prompt',{session,productId,locale}),
    offerAnswer: (message,locale)=>request('/coupon-answer',{session,message,locale}),
    coupon: fields=>request('/coupon',{...fields,session}),
    voiceStart: ({locale,mode,consent,sdp,origin,productId,client}) => {
      if (consent !== true || !['call','dictate'].includes(mode)) throw new TypeError('Choose a voice mode and obtain permission')
      return request('/voice-start',{session,locale,mode,consent,...(sdp && {sdp}),...(origin && {origin}),...((sdp || origin) && {productId,client})})
    },
    voiceTurn: ({callId,pcm,productId,client,signal}) => {
      if (typeof callId !== 'string' || !callId || typeof pcm !== 'string' || pcm.length < 12800 || pcm.length > 853336)
        throw new TypeError('Invalid voice input')
      return request('/voice-turn',{session,callId,turnId:crypto.randomUUID(),pcm,productId,client},signal)
    },
    voicePing: async (callId,signal,after,reports,client) => {
      const result = await request('/voice-ping',{session,callId,after,client,...(reports?.length && {reports})},signal)
      if (result.active !== true) throw new Error('Voice session inactive')
      return result
    },
    voiceEnd: callId => request('/voice-end',{session,callId}),
    handoff: after => request('/handoff', {session,after}),
    replies: after => request('/replies', {session,after}),
    withdrawMeasurement,
    track: (type, productId, quantity) => {
      if (!link || typeof location === 'undefined') return
      if(globalThis.navigator?.doNotTrack==='1' || globalThis.navigator?.globalPrivacyControl)
        return withdrawMeasurement().catch(()=>undefined)
      if (!visible())return
      const productEvent=['product_view','add_to_cart','recommendation_impression'].includes(type)
      if (!productEvent && !['page_view','chat_open','product_checkout_click','bubble_shown','bubble_clicked','action_button_clicked','exit_shown','exit_opened','engaged_view','blog_read','scroll_depth'].includes(type)) return
      if(type==='scroll_depth' && (!Number.isInteger(quantity) || quantity<50 || quantity>100))return
      if (productEvent &&
        (typeof productId !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(productId))) return
      if (type === 'add_to_cart' && (!Number.isInteger(quantity) || quantity < 1 || quantity > 999)) return
      const campaign = {}
      const params = new URLSearchParams(location.search)
      for (const field of ['source','medium','campaign','term','content']) {
        const value = params.get('utm_' + field)?.trim()
        if (value && value.length <= (field === 'source'||field === 'medium' ? 80 : 191) && /^[\p{L}\p{M}\p{N} ._-]+$/u.test(value))
          campaign[field] = value
      }
      let path = '/'
      try {
        const decoded = decodeURIComponent(location.pathname)
        if (decoded.length <= 255 && /^\/(?!\/)[\p{L}\p{M}\p{N}._/-]*$/u.test(decoded)) path = decoded
      } catch { /* Invalid encoding must not interrupt checkout. */ }
      const body = {
        consent:true, session, eventId:crypto.randomUUID(), type, path, experimentToken:tests.token,
        campaign:Object.keys(campaign).length ? campaign : undefined
      }
      if(type==='page_view' && !withdrawn && options.measurement){
        if(options.measurement.clickIds?.consent===true){
          for(const name of ['gclid','gbraid','wbraid','fbclid','msclkid','ttclid']){
            const value=params.get(name)
            if(value && /^[A-Za-z0-9._-]{1,191}$/.test(value)){
              body.click={name,value,consent:true}
              break
            }
          }
        }
        // The site supplies IDs after consent. Niwa never reads analytics or advertising cookies.
        const {ga4,meta}=options.measurement,targets={}
        if(ga4?.consent===true && typeof ga4.clientId==='string' && /^[1-9]\d{0,19}\.[1-9]\d{0,19}$/.test(ga4.clientId))
          targets.ga4={consent:true,clientId:ga4.clientId}
        if(meta?.consent===true && typeof meta.browserId==='string' && /^fb\.\d{1,2}\.\d{13}\.\d{1,24}$/.test(meta.browserId))
          targets.meta={consent:true,browserId:meta.browserId}
        if(Object.keys(targets).length){
          body.measurement=targets
          measurementSent=true
        }
      }
      if (productEvent) body.productId = productId
      if (type === 'add_to_cart') body.quantity = quantity
      if (type === 'scroll_depth') body.depth = quantity
      return request('/events',body).catch(() => undefined)
    },
    visit: ({ref, productId, consent}) => {
      if (consent !== true) throw new Error('Referral consent required')
      return request('/visit', {ref, productId, consent, ...link})
    },
    lead: (email, consent) => {
      if (consent !== true) throw new Error('Contact consent required')
      return request('/leads', {email, consent, ...link})
    },
    askForProduct: ({product,email,consent}) => {
      if (consent !== true) throw new Error('Contact consent required')
      return request('/leads',{product,email,consent})
    },
    leadStart: input => leadRequest('/lead-start',input),
    leadStatus: input => leadRequest('/lead-status',input),
    leadAnswer: input => leadRequest('/lead-answer',input,{questionId:input.questionId,answer:input.answer}),
    slots: (id,memberId) => request('/slots?productId=' + encodeURIComponent(id)+(memberId?'&memberId='+encodeURIComponent(memberId):'')),
    get savedCartActive() { return active },
    saveCart: ({items,consent,locale,email,phone,testId}) => {
      if (consent !== true || !items?.length) throw new Error('Consent and a nonempty cart are required')
      if ((email !== undefined) === (phone !== undefined)) throw new Error('Select one reminder channel')
      const value = email ?? phone
      if (typeof value !== 'string' || !value.trim()) throw new Error('Provide a reminder address')
      const contact = email !== undefined ? {email:value.trim()} : {phone:value.trim()}
      return reminder('/cart-save',{...cartInput({items}),locale,consent,testId,...contact})
    },
    updateCart: items => reminder('/cart-update',cartInput({items})),
    stopCart: () => reminder('/cart-stop',{}),
    restoreCart: token => {
      if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Invalid cart link')
      return reminder('/cart-restore',{token})
    },
    quote: cart => price('/quote',cartInput(cart)),
    checkout: ({items, delivery, coupon, expectedTotal, requestId, visitId}) => price('/checkout', {
      ...cartInput({items,delivery,coupon}), expectedTotal, requestId, visitId, ...link
    }),
    book: async ({productId, slot, email, memberId, name, phone, answers, whatsAppConfirmation, bookingLocale, requestId, visitId, forLeadForm, expectedTotal, bookingUpdates, meetConsent}) => {
      if (expectedTotal !== undefined && (!Number.isSafeInteger(expectedTotal) || expectedTotal < 0))
        throw new TypeError('Use an integer service price in minor units')
      const result = await request('/book', {productId, slot, email, memberId, name, phone, answers, requestId, visitId, expectedTotal,
        ...(whatsAppConfirmation===true&&{whatsAppConfirmation:true,bookingLocale}),
        ...link,...(forLeadForm===true?{leadFormSession:session}:!link&&{bookingSession:session}),...(bookingUpdates===true && {bookingUpdates:true}),
        ...(meetConsent===true && {meetConsent:true})})
      if (typeof result?.id !== 'string' || !result.id || !['confirmed','cancelled','expired','pending_payment'].includes(result.status))
        throw new Error('Unknown booking status')
      if (result.status === 'pending_payment') {
        const review = result.checkout
        if (typeof review?.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(review.id) ||
            review.url !== new URL(root).origin + '/checkout/' + review.id ||
            !['pending','approved'].includes(review.status) || !Number.isFinite(Date.parse(review.expiresAt)) ||
            !(expectedTotal > 0) || review.total !== expectedTotal)
          throw new Error('Invalid booking checkout')
      }
      return result
    }
  }
}

export function priceLabel({price, currency, durationMinutes}, tag) {
  const locale = tag && languageTag(tag)
  const amount = money(price,currency,locale)
  if (!durationMinutes) return amount
  const duration = new Intl.NumberFormat(locale,{style:'unit',unit:'minute'}).format(durationMinutes)
  return amount + ' · ' + duration
}
