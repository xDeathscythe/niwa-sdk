import {priceLabel} from './api.js'
import {canBackorder} from './availability.js'
import {offerName} from './offers.js'
import {el} from './chat-panel.js'
import {deliveryControl} from './delivery.js'
import {reminderControl} from './recovery.js'

// The visitor's cart. It lives in this tab, or in the site's own cart when the site connects one.
export function chatCart({api,own,t,locale,base,store,panels,run,button,workspace,track,changed,visitId,alive}){
  const cart=new Map(),state={}
  let revision=0,edit=0,updateFailed=false,unresolved=false,box
  const products=()=>workspace.catalog.products
  const isNative=p=>!p.source || p.source==='native'
  // An imported offer reports only whether it is available. Its own site counts the stock.
  const most=p=>canBackorder(p)?999:p.stock<1?0:isNative(p)?p.stock:999
  const items=()=>[...cart.values()].map(({p,quantity})=>({productId:p.id,quantity}))
  const count=()=>[...cart.values()].reduce((sum,line)=>sum+line.quantity,0)
  const shown=()=>!!box?.node.isConnected
  const adopt=()=>{
    state.policy=workspace.catalog.delivery??{pickup:false,zones:[]}
    state.commerce=workspace.catalog.commerce
    if(state.issued && Date.parse(state.issued.expiresAt)>Date.now())state.commerce={formats:[],promotions:[],...state.commerce,coupons:true}
  }
  adopt()
  async function read(){
    replace(await own.read().catch(()=>{throw Error(t.cartFailed)}))
    changed(count())
  }
  function replace(lines){
    cart.clear()
    for(const {productId,quantity} of lines){
      const p=products().find(item=>item.id===productId)
      if(p)cart.set(p.id,{p,quantity})
    }
  }
  // The one place that changes the cart. Returns why the store refused, if it did.
  async function put(p,quantity){
    const added=quantity-(cart.get(p.id)?.quantity||0)
    if(added>0 && quantity>most(p))return t.cartChanged
    if(added>0 && cart.size && state.commerce?.formats.some(f=>f.interval && (f.productId===p.id || cart.has(f.productId))))return t.separate
    if(own){
      replace(await own.set(p,quantity).catch(()=>{throw Error(t.cartFailed+': '+offerName(p))}))
    }else if(quantity>0)cart.set(p.id,{p,quantity})
    else cart.delete(p.id)
    if(added>0)track('add_to_cart',p.id,added)
    state.requestId=undefined
    if(!own && api.savedCartActive && !unresolved)sync()
    changed(count(),added>0)
  }
  function sync(){
    const seq=++edit,lines=items()
    updateFailed=false
    api.updateCart(lines).then(()=>{
      if(alive() && seq===edit && !lines.length && shown())draw(t.remindersStopped)
    },error=>{
      if(seq!==edit || !alive())return
      if(!api.savedCartActive){
        if(shown())draw(t.remindersStopped)
        return
      }
      updateFailed=true
      if(!shown())return
      if(error.status===409)void recheck()
      else draw()
    })
  }
  async function recheck(notice=t.cartChanged,force=false){
    const seen=revision
    try{
      await workspace.refresh()
      if(seen!==revision || !alive() || !force && !shown())return
      adopt()
      for(const line of cart.values()){
        const p=products().find(item=>item.id===line.p.id && item.kind==='product' && isNative(item))
        line.p=p||{...line.p,stock:0,backorders:'no'}
      }
      state.requestId=undefined
      draw(notice,false)
    }catch{if(seen===revision && shown())draw(t.reminderError,false)}
  }
  // Opens a fresh card at the end of the conversation.
  async function view(notice){
    if(own)await read()
    box=panels.show('cart')
    draw(notice)
    box.follow()
  }
  function draw(notice,checkAgain=true){
    if(!shown())box=panels.show('cart')
    ++revision
    const card=box.card,heading=el('div',notice,'cart-view'),lines=items()
    heading.role='status'
    heading.tabIndex=-1
    heading.hidden=!notice
    card.setAttribute('aria-label',t.cart)
    card.replaceChildren(el('strong',t.cart),heading)
    if(notice)heading.focus({preventScroll:true})
    const reminder=!own && reminderControl({el,api,t,content:cart.size,settings:workspace.widget.recovery,
      save:input=>run(async()=>{
        try{await api.saveCart({...input,locale:String(locale),items:items()})}
        catch(error){
          if(error.status===409)return recheck(t.reminderError)
          throw Error(t.reminderError)
        }
        state.requestId=undefined
        draw()
        card.querySelector('.reminder button')?.focus({preventScroll:true})
      }),
      stop:()=>run(async()=>{
        ++edit
        try{await api.stopCart()}catch{throw Error(t.reminderError)}
        updateFailed=unresolved=false
        state.requestId=undefined
        draw(t.remindersStopped)
      }),
      retry:updateFailed && (()=>{sync();draw()})
    })
    if(api.savedCartActive && reminder)card.append(reminder)
    if(!cart.size)return card.append(el('p',t.empty))
    const change=(p,delta)=>async()=>draw(await put(p,(cart.get(p.id)?.quantity||0)+delta))
    for(const {p,quantity} of cart.values()){
      const line=el('div','','line'),steps=el('div','','steps')
      const less=button('−',change(p,-1)),more=button('+',change(p,1))
      less.setAttribute('aria-label',quantity===1?t.remove:t.less)
      more.setAttribute('aria-label',t.more)
      more.disabled=quantity>=most(p) || state.commerce?.formats.some(f=>f.productId===p.id && f.interval)
      steps.append(less,el('span',String(quantity)),more)
      if(p.image && URL.canParse(p.image,base)){
        const image=el('img')
        Object.assign(image,{src:new URL(p.image,base).href,alt:'',referrerPolicy:'no-referrer'})
        line.append(image)
      }else line.style.gridTemplateColumns='0 1fr auto'
      if(!line.firstChild)line.append(el('span'))
      const delayed=p.backorders==='notify' && quantity>p.stock?' · '+t.backorder+' × '+(quantity-p.stock):''
      line.append(el('strong',offerName(p)+delayed),el('span',quantity<=most(p)?priceLabel({...p,price:p.price*quantity},locale):t.out),steps)
      card.append(line)
    }
    if(own){
      if(own.checkout)card.append(button(t.pay,()=>{track('product_checkout_click');return own.checkout()},'primary site-checkout'))
      return
    }
    if(workspace.preview)return
    const checkout=order=>run(async()=>{
      track('product_checkout_click')
      try{
        const {url}=await api.checkout({...order,visitId:await visitId()}),target=new URL(url,base)
        if(target.origin!==new URL(base).origin || !target.pathname.startsWith('/checkout/'))throw Error('Invalid checkout address')
        // The checkout opens in the language the shopper just used here.
        target.searchParams.set('lang',String(locale))
        if(alive())location.assign(target.href)
      }catch(error){
        if(error.status===409)return recheck()
        throw error
      }
    })
    if(!updateFailed && !unresolved && [...cart.values()].every(({p,quantity})=>quantity<=most(p)))
      card.append(deliveryControl(api,items(),state,t,locale,checkout,checkAgain?()=>recheck():undefined))
    if(!api.savedCartActive && reminder)card.append(reminder)
  }
  async function checkout(){
    await view()
    box.card.querySelector('.delivery select')?.focus({preventScroll:true})
    const review=box.card.querySelector('.delivery,.site-checkout')
    review?.scrollIntoView({block:'nearest'})
  }
  async function restore(token){
    let notice=t.restoreFailed,redeemed=false
    try{
      const saved=await api.restoreCart(token)
      redeemed=true
      await workspace.refresh()
      const next=new Map()
      for(const {productId,quantity} of saved.items){
        const p=products().find(item=>item.id===productId)
        if(!p || p.kind!=='product' || !isNative(p) || !Number.isSafeInteger(quantity) || quantity<1 || quantity>most(p) || next.has(productId))throw Error()
        next.set(productId,{p,quantity})
      }
      if(!alive())return
      adopt()
      cart.clear()
      for(const [id,line] of next)cart.set(id,line)
      ++edit
      updateFailed=unresolved=false
      state.destination=state.requestId=undefined
      changed(count())
      notice=saved.changed?t.cartChanged:t.cartRestored
    }catch(error){
      // A consumed link whose catalog cannot be verified must not adopt an unrelated local cart.
      if(redeemed)unresolved=true
      if(error.status===409 && cart.size)return recheck(t.restoreFailed,true)
    }
    return view(notice)
  }
  return {put,view,checkout,restore,read,items,adopt,shown,get size(){return cart.size},quantity:id=>cart.get(id)?.quantity||0,
    get applied(){return state.issued?.code===state.coupon && Date.parse(state.issued?.expiresAt)>Date.now()?state.issued:undefined},
    coupon({code,expiresAt}){
      state.coupon=code
      state.issued={code,expiresAt}
      adopt()
      state.requestId=undefined
      changed(count())
      if(shown())draw()
    },
    held:id=>cart.get(id)?.p,
    fill(lines){
      for(const {productId,quantity} of lines){
        const p=products().find(item=>item.id===productId)
        if(p?.kind==='product' && quantity<=most(p))cart.set(p.id,{p,quantity})
      }
      changed(count())
    }}
}
