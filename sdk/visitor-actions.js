// The Hub sends only pages of the registered site. The browser checks its own address as well.
export function sitePage(url){
  if(!URL.canParse(url))return
  const page=new URL(url)
  if(page.origin===location.origin && !page.username && !page.password && page.href!==location.href)return page.href
}

/** Opens the page the visitor asked for after a short wait. `stop` keeps them where they are. */
export function openPage(url,{wait=2500,before,signal}={}){
  const timer=setTimeout(()=>{before?.();location.assign(url)},wait)
  const stop=()=>clearTimeout(timer)
  signal?.addEventListener('abort',stop,{once:true})
  return stop
}

const lines=value=>(Array.isArray(value)?value:[]).filter(line=>typeof line?.productId==='string' &&
  Number.isSafeInteger(line.quantity) && line.quantity>0 && line.quantity<1000)

// A cart that never answers must not hold the conversation.
const within=(ms,work)=>{
  let timer
  return Promise.race([Promise.resolve().then(work),new Promise((_,fail)=>{timer=setTimeout(fail,ms,new Error('The cart did not answer'))})])
    .finally(()=>clearTimeout(timer))
}
// The store holds the contact and its reminder grant. A failed reminder must never repeat a cart write.
async function syncRecovery(recovery,items){
  if(!recovery)return
  try{
    if(await within(3000,()=>recovery.hasConsent())!==true)return
    await within(5000,()=>recovery.sync(items.map(({productId,quantity})=>({productId,quantity}))))
  }catch{console.warn('The connected store could not update cart reminders.')}
}
/** The site's own cart behind four calls. Every change is read back, so Niwa shows what the site really holds. */
export function siteCart(adapter){
  if(!adapter)return
  for(const name of ['add','update','remove','read'])
    if(typeof adapter[name]!=='function')throw new TypeError('The cart needs add, update, remove and read functions')
  const read=async()=>{
    const raw=await within(5000,()=>adapter.read())
    const valid=lines(raw)
    if(!Array.isArray(raw)||valid.length!==raw.length)throw Error('Cart unavailable')
    return valid
  }
  return {
    read,
    async set(product,quantity){
      const before=await read()
      const line=before.find(item=>item.productId===product.id)
      if(quantity===(line?.quantity??0))return before
      // A site can save the change and report an error, or resolve without saving.
      await within(15000,()=>!line?adapter.add(product,quantity):quantity?adapter.update(line,quantity):adapter.remove(line)).catch(()=>{})
      const after=await read()
      const now=after.find(item=>item.productId===product.id)
      if((now?.quantity??0)!==quantity)throw Error('Cart change unconfirmed')
      await syncRecovery(adapter.recovery,after)
      return after
    },
    checkout:typeof adapter.checkout==='function'?()=>adapter.checkout():undefined
  }
}

// Only the active tab continues the conversation. No cart-reminder grant, contact fields or analytics IDs.
const key=store=>'niwa_resume_'+store
export function keepVisit(store,visit){
  try{
    const prior=JSON.parse(sessionStorage.getItem(key(store))||'null')
    if(prior && JSON.stringify({...visit,at:prior.at})===JSON.stringify(prior))return
    sessionStorage.setItem(key(store),JSON.stringify({...visit,at:Date.now()}))
  }catch{/* The page opens without the chat history. */}
}
export function takeVisit(store){
  try{
    const visit=JSON.parse(sessionStorage.getItem(key(store))||'null')
    const age=Date.now()-visit?.at
    if(visit && age>=0 && age<43200000 && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visit.session))
      return {session:visit.session,open:visit.open===true,measured:visit.measured===true,cart:lines(visit.cart),
        coupon:typeof visit.coupon?.code==='string' && /^[\p{L}\p{M}\p{N}_-]{1,48}$/u.test(visit.coupon.code) &&
          Date.parse(visit.coupon.expiresAt)>Date.now()?visit.coupon:undefined,
        unlocked:visit.unlocked===true,staff:visit.staff===true,cursor:Number.isSafeInteger(visit.cursor)?visit.cursor:0,
        thread:(Array.isArray(visit.thread)?visit.thread:[]).filter(m=>typeof m?.text==='string').slice(-12)}
    if(visit)dropVisit(store)
  }catch{dropVisit(store)}
}
export function dropVisit(store){
  try{sessionStorage.removeItem(key(store))}catch{/* Nothing was kept. */}
}
