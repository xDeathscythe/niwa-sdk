import {labels} from './labels.js'
import {orderable} from './availability.js'
import {frontend,scheduler as calendarStyle} from './native-visitor-assets.js'
import {startVisitor} from './native-visitor-scope.js'
import {nativeCards,nativeProduct,bindNativeCards} from './native-cards.js'
import {nativePrompts,bubble} from './native-prompts.js'
import {nativeHandoff} from './native-handoff.js'
import {nativeLead} from './native-lead.js'
import {mountScheduler} from './native-scheduler.js'
import {priceLabel} from './api.js'
import {offerName} from './offers.js'
import {visitorPage} from './visitor-page.js'
import {el,panels,pillSpacing} from './chat-panel.js'
import {shopCards,cost} from './chat-cards.js'
import {chatCart} from './chat-cart.js'
import {visitorVoice} from './chat-voice.js'
import {inlineValidation} from './form-validation.js'
import {chatOffer,contactFields} from './chat-offer.js'
import {productRequest} from './product-request.js'
import {keepVisit,openPage,siteCart,sitePage} from './visitor-actions.js'

const font=(name,range)=>'@font-face{font-family:"Niwa Manrope";font-weight:400 700;font-display:swap;src:url("'+name+'") format("woff2");unicode-range:'+range+'}'
// The typeface of the original chat. It travels with the chat, never with the launcher.
const fonts=()=>font(new URL('./native-font-cyrillic.woff2',import.meta.url).href,'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116')+
  font(new URL('./native-font-latin-ext.woff2',import.meta.url).href,'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF')+
  font(new URL('./native-font-latin.woff2',import.meta.url).href,'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD')
const extraStyle=`
.niwa-widget,.niwa-attention-bubble{--niwa-font-family:"Niwa Manrope",Manrope,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
.niwa-widget .niwa-message__text{color:inherit!important;margin:0!important;font-family:var(--niwa-font-family)!important}
.niwa-widget:is([data-niwa-theme=dark],[data-niwa-theme=neutral]){--niwa-color-message-time:#d1d5db}
.niwa-widget:is([data-niwa-theme=dark],[data-niwa-theme=neutral]) .niwa-message__time{color:var(--niwa-color-message-time)!important}
.niwa-widget .niwa-sdk-cart{margin-inline-start:auto;margin-inline-end:6px;--py:5px;--px:.75em;${pillSpacing};white-space:nowrap;font:600 11.5px/1.3 var(--niwa-font-family)!important;color:var(--niwa-product-text,currentColor);background:var(--niwa-product-control-bg)}
.niwa-shortcode .niwa-sdk-cart{margin-block-start:8px;margin-inline-end:12px}
.niwa-widget .niwa-sdk-cart[hidden]{display:none}
.niwa-widget [data-niwa-voice]{display:grid;place-items:center;width:30px;height:32px;flex:none;color:var(--niwa-product-text,currentColor);opacity:.8}
.niwa-widget [data-niwa-voice][hidden]{display:none}
.niwa-widget [data-niwa-voice]:hover{opacity:1}
.niwa-widget .niwa-suggestions [data-code="sdk-handoff"]{background:none;backdrop-filter:none;box-shadow:none;opacity:.72;padding-inline:8px}
.niwa-widget .niwa-message__text{unicode-bidi:plaintext;text-align:start!important}
.niwa-widget[dir=rtl],.niwa-widget[dir=rtl] :is(.niwa-morph__textarea,.niwa-center__textarea){text-align:right!important}
/* Every text keeps the order of its own language: an English sentence on an Arabic page ends with its full stop. */
.niwa-widget[dir=rtl] *{unicode-bidi:plaintext}
.niwa-widget[dir=rtl] .niwa-message{margin-left:var(--niwa-space-md);margin-right:calc(var(--niwa-space-md) - 2px)}
.niwa-widget[dir=rtl] .niwa-message--bot .niwa-message__bubble{border-bottom-left-radius:var(--niwa-radius-xl);border-bottom-right-radius:var(--niwa-radius-sm)}
.niwa-widget[dir=rtl] .niwa-message--user .niwa-message__bubble{border-bottom-right-radius:var(--niwa-radius-xl);border-bottom-left-radius:var(--niwa-radius-sm)}
.niwa-widget[dir=rtl] .niwa-message--bot.niwa-message--continuation .niwa-message__bubble{border-top-left-radius:var(--niwa-radius-xl);border-top-right-radius:var(--niwa-radius-sm)}
.niwa-widget[dir=rtl] .niwa-message--user.niwa-message--continuation .niwa-message__bubble{border-top-right-radius:var(--niwa-radius-xl);border-top-left-radius:var(--niwa-radius-sm)}
.niwa-widget[dir=rtl] .niwa-message--user .niwa-message__time{text-align:left}
.niwa-widget[dir=rtl] :is(.niwa-actions,.niwa-quick-replies){padding-left:var(--niwa-space-lg);padding-right:calc(28px + var(--niwa-space-sm) + var(--niwa-space-lg))}
.niwa-widget[dir=rtl] .niwa-product-focus__close{margin-left:0!important;margin-right:auto!important}
.niwa-widget[dir=rtl] .niwa-product-focus__old-price{margin-left:0;margin-right:6px}
.niwa-widget[dir=rtl] :is(.niwa-product-panel__back,.niwa-scheduler__back,.niwa-scheduler__nav) svg{transform:scaleX(-1)}
.niwa-widget[dir=rtl] .niwa-scheduler__field--select::after{right:auto;left:18px}
.niwa-widget[dir=rtl] .niwa-scheduler__select{padding-right:16px!important;padding-left:42px!important}
`

// Loaded on open or when the browser is idle. It takes over the launcher that visitor-mount.js has already drawn.
export function startChat(context){
  const {options,shop,api,workspace,data,agency,host,style,config,locale,ajax,signal,pill}=context
  const lang=locale.toLowerCase().split('-')[0]
  const t={...(Object.hasOwn(labels,lang)?labels[lang]:labels.en),...options.labels}
  const format=locale==='sr'?'sr-Latn':locale
  const hub=options.workspaceBase
  const log=host.querySelector('[role=log]')
  const panel=host.querySelector('.niwa-morph,.niwa-center,.niwa-shortcode')
  const input=host.querySelector('textarea')
  style.textContent=fonts()+frontend.replaceAll('url(niwa-grain.png)','url("'+new URL('./native-grain.png',import.meta.url).href+'")')+calendarStyle+config.layout+extraStyle
  agency.bookingLabel??=t.book
  agency.details??=t.details
  Object.assign(config.labels,{catalog_cta:agency.bookingLabel,view_product:agency.details,
    ...(shop && {add_to_cart:t.add,select_options:t.options})})
  if(shop && !data.widget.catalog)config.product_card.action_mode='store'
  if(shop)input.maxLength=1500

  // A shop snippet on an agency backend. Its hosted calendar belongs to the site, so only the site's callback can open it.
  const simple=!shop && options.shop===true
  const unbookable=simple && agency.bookingService && !options.onBook
  const own=workspace?.preview?undefined:siteCart(options.cart)
  const cards=panels(host,signal)
  const checking=!!workspace?.checking
  const gate=!checking && workspace?.widget.beforeChat
  const resume=workspace?.resumed
  let unlocked=!!resume?.unlocked,discount,restoring=false
  const locked=()=>gate && !unlocked
  const handoff=!checking && workspace?.widget.handoff?t.handoff:''
  const services=()=>workspace.catalog.products.filter(p=>p.kind==='service' && p.source==='native' && p.stock>0)
  let native,live,voice,calendar,notices,turn,topic,drafts=[],stopPage,selected
  let selectionPage=location.href
  function select(id){
    selected=id
    selectionPage=location.href
  }
  function subject(){
    if(!workspace)return {client:{}}
    return visitorPage(workspace.catalog,workspace.widget,location.href,selectionPage===location.href?selected:undefined)
  }
  // One calendar per service of a shop. A time held for payment is still there when the visitor comes back to it.
  const calendars=new Map()
  const alive=()=>!signal.aborted && host.isConnected
  const isOpen=()=>!host.hidden && native.MorphController.isOpen()
  const track=(...event)=>workspace?.api.track(...event)

  async function run(action){
    try{await action()}
    catch(error){
      if(error?.status===402)return context.destroy()
      if(alive())cards.show('note',el('p',error.message))
    }
  }
  function button(label,action,css){
    const node=el('button',label,css)
    node.type='button'
    node.onclick=async()=>{
      node.disabled=true
      await run(action)
      node.disabled=false
    }
    return node
  }
  // The renderer draws an answer right after its response. Cards that belong to the answer follow it.
  const afterAnswer=work=>{const tick=()=>native.ChatClient.isSending()?setTimeout(tick,16):alive() && void run(work);setTimeout(tick,0)}
  const say=(text,who='bot')=>native.MessageRenderer.addMessage(text,who)

  const shopfront=workspace && shopCards({t,locale:format,base:hub,siteCart:!!own,config,panelRoot:host,related:workspace.api.related})
  const cart=shop && chatCart({api:workspace.api,own,t,locale:format,base:hub,store:options.store,panels:cards,run,button,workspace,track,alive,
    visitId:async()=>workspace.visit,
    changed(count,added){
      cartButton.textContent=t.cart+' ('+count+')'
      cartButton.hidden=!count
      if(added)notices?.cart(()=>!cart.size)
      if(!restoring){keep();discount?.changed()}
    }})
  const cartButton=el('button',t.cart,'niwa-sdk-cart')
  cartButton.type='button'
  cartButton.hidden=true
  if(shop){
    host.querySelector('.niwa-morph__close,.niwa-center__close,.niwa-shortcode__body').before(cartButton)
    cartButton.onclick=()=>run(()=>{voice?.stop();return cart.view()})
  }

  function closeProduct(){
    const close=host.querySelector('.niwa-product-focus:not([hidden]) .niwa-product-focus__close')
    if(close?.dataset.productAction==='panel-close')close.click()
    close?.click()
  }
  // A grid the visitor asked for goes to the end of the conversation.
  function grid(offers){
    const list=shopfront.cards(offers)
    const node=native.ProductManager.renderProducts(list,true,{})
    if(node){
      log.append(node);log.scrollTop=log.scrollHeight
      for(const card of list)track('recommendation_impression',shopfront.offerId(card.id))
    }
    return node
  }
  let shown=0,category='',proposed=false
  const clearChoices=()=>native.MessageRenderer.clearSuggestions()
  async function browse(more=false){
    clearChoices()
    await workspace.refresh().catch(()=>{})
    cart.adopt()
    if(!more)shown=0
    const allowed=new Set(),branches=new Set([category]),categories=workspace.catalog.commerce?.categories??[]
    if(category)for(const c of categories)if(branches.has(c.id)||branches.has(c.parentId)){branches.add(c.id);c.productIds.forEach(id=>allowed.add(id))}
    const groups=new Map()
    for(const p of workspace.catalog.products)if(!category||allowed.has(p.id)){
      const key=p.variant?.groupId??p.id
      groups.set(key,[...(groups.get(key)??[]),p])
    }
    const list=[...groups.values()].slice(shown,shown+6)
    if(!list.length)return cards.show('note',el('p',t.empty))
    shown+=list.length
    grid(list.flat())
    const chips=[]
    if(shown<groups.size)chips.push([t.showMore,'sdk-more'])
    if(!more)for(const [i,c] of categories.entries())if(!c.parentId && i<30)chips.push([c.name,'sdk-category-'+i])
    if(chips.length)native.MessageRenderer.renderSuggestions(chips.slice(0,8).map(c=>c[0]),chips.slice(0,8).map(c=>c[1]),true)
  }
  async function openProduct(id){
    await workspace.refresh().catch(()=>{})
    if(!alive())return
    const offers=workspace.catalog.products.filter(p=>p.id===id||p.variant?.groupId===id)
    if(!offers.length)return
    const {groupId}=offers[0].variant??{}
    const group=groupId?workspace.catalog.products.filter(p=>p.variant?.groupId===groupId):offers
    const [card]=shopfront.cards(group),exact=offers.length===1 && groupId && card.variations.find((_,i)=>group[i].id===id)
    if(exact)Object.assign(card,{preview_variation_id:exact.id,preview_attributes:exact.attributes,preview_image:exact.image,price:exact.price})
    const node=native.ProductManager.renderProducts([card],true,{})
    if(!node)return
    log.append(node)
    const subject=offers.length===1?id:undefined
    node.querySelector('.niwa-product-tile__open')?.click()
    // The view fills in its options a moment later. The address already names the exact offer.
    setTimeout(()=>{
      if(subject && subject!==selected)track('product_view',subject)
      select(subject)
    },0)
  }

  function receipt(label,offer,quantity){
    const row=el('div','','actions')
    row.append(button(t.cart,()=>cart.view(),'primary'))
    cards.show('receipt-'+crypto.randomUUID(),el('strong',label),
      el('p',offerName(offer)+(quantity?' · '+quantity+' · '+priceLabel({...offer,price:offer.price*quantity},format):'')),...(cart.size?[row]:[]))
  }
  /** `next` turns the quantity the cart holds now into the new one. */
  async function change(offer,next,label){
    if(own)await cart.read()
    const quantity=next(cart.quantity(offer.id))
    const refused=await cart.put(offer,quantity)
    if(refused)return cart.view(refused)
    receipt(label,offer,quantity)
  }

  async function book(service,overlay=false){
    if(workspace?.preview)return
    leadForm?.close()
    voice?.stop()
    if(simple && options.onBook){
      native.MorphController.close()
      return options.onBook(...(agency.bookingService?[agency.bookingService]:[]))
    }
    if(!shop){
      if(calendar?.open && !overlay)return calendar.open({teamMemberId:service?.memberId})
      if(!overlay)native.MorphController.close()
      if(calendar?.openOverlay)return calendar.openOverlay()
      return options.onBook?.()
    }
    clearChoices()
    const list=services()
    const offer=list.find(p=>p.id===(service?.id??service)) ?? (list.length===1?list[0]:undefined)
    visited=true
    if(!isOpen())native.MorphController.open('launcher_click')
    if(!offer){
      if(!list.length)return options.onBook?.()
      return void grid(list)
    }
    closeProduct()
    select(offer.id)
    if(!calendars.has(offer.id))calendars.set(offer.id,mountScheduler({host,base:location.origin,store:options.store,locale,native,config,
      options:{...options,booked:slot=>{
        calendars.get(offer.id)()
        calendars.delete(offer.id)
        const when=new Intl.DateTimeFormat(format,{dateStyle:'full',timeStyle:'short'}).format(new Date(slot))
        cards.show('receipt-'+crypto.randomUUID(),el('strong',t.booked),el('p',offer.title),el('p',when))
      }},
      data:{widget:{agency:{bookingService:offer.id,bookingLabel:t.book}}},
      workspace:{api:workspace.api,shop,action(){},get visit(){return workspace.visit},proposal:offer.id===workspace.landing && !proposed?workspace.proposal:undefined}}))
    if(offer.id===workspace.landing)proposed=true
    void calendars.get(offer.id).open({teamMemberId:service?.memberId}).catch(()=>{})
  }

  function contact(){
    voice?.stop()
    if(leadForm)return leadForm.open()
    const form=el('form'),email=el('input'),agree=el('input'),error=el('div'),send=el('button',t.send,'primary')
    Object.assign(email,{type:'email',autocomplete:'email',required:true,placeholder:t.email})
    email.setAttribute('aria-label',t.email)
    Object.assign(agree,{type:'checkbox',required:true})
    const label=el('label',t.agree)
    label.prepend(agree)
    send.type='submit'
    const valid=inlineValidation(form,error,t)
    form.append(email,label,error,send)
    form.onsubmit=event=>{
      event.preventDefault()
      if(valid())void run(async()=>{
        await workspace.api.lead(email.value,agree.checked)
        form.replaceWith(el('p',t.saved))
      })
    }
    clearChoices()
    cards.show('contact',el('strong',t.contact),form)
    email.focus({preventScroll:true})
  }

  // Early cards and whole sentences, drawn by the original renderer and never kept in its history.
  const forget=()=>{for(const node of drafts)node?.remove();drafts=[]}
  const answerCards=products=>shop?shopfront.cards(products):nativeCards((products||[]).filter(p=>p.id===agency.bookingService && p.kind==='service' && p.image &&
    p.storeId===options.store && p.source==='native').map(p=>({...p,priceLabel:cost(p,format,t)})))
  function preview({products,text}){
    if(products){
      const next=answerCards(products)
      if(next.length){
        drafts[0]?.remove()
        drafts[0]=native.ProductManager.renderProducts(next,true,{})
      }
    }
    if(!text)return
    native.MessageRenderer.hideTyping()
    drafts[1]??=native.MessageRenderer.addMessage(text,'bot',{skipSave:true,skipScroll:true})
    const line=drafts[1]?.querySelector('.niwa-message__text')
    if(line)line.textContent=text
  }
  function stay(){
    stopPage?.()
    stopPage=undefined
    host.querySelector('[data-code="sdk-stay"]')?.remove()
  }
  // Only known offers go with a typed or spoken question. An unreadable cart is unknown, not empty.
  async function clientState(page){
    const service=shop?undefined:agency.bookingService
    let lines=[]
    try{
      if(shop && own)await cart.read()
      if(shop)lines=cart.items()
      else if(own)lines=await own.read()
    }catch{lines=undefined}
    const sold=new Set(workspace.catalog.products.map(p=>p.id))
    const buys=shop?!data.widget.catalog:!!own
    const can=[...(buys?[own?'site_cart':'cart']:[]),'page',...(shop?services().length:service)?['booking']:[],'notify']
    return {can,...page.client,...(service && {service}),
      ...(lines && {cart:lines.filter(line=>sold.has(line.productId)).slice(0,50).map(({productId,quantity})=>({productId,quantity}))})}
  }
  /** One message. A newer one replaces it, and its early cards leave together with it. */
  async function ask(message){
    turn?.abort()
    stay()
    voice?.stop()
    const current=turn=new AbortController()
    const page=subject()
    try{
      return await workspace.api.chat(message,shop?page.productId:undefined,{signal:current.signal,client:await clientState(page),locale,
        onPreview:frame=>{if(turn===current && alive())preview(frame)}})
    }catch(error){
      if(current.signal.aborted)return {replaced:true}
      if(error?.status===402)context.destroy()
      throw error
    }finally{
      forget()
      if(turn===current)turn=undefined
    }
  }
  /**
   * Carries out the actions the Hub checked. The page's own cart, calendar and forms do the work.
   * It never rejects: a failed action is named in the answer, so nobody has to send the message again and repeat the others.
   */
  async function act(actions=[]){
    const lines=[],choices=[],later=[]
    let booking,failed=false
    async function one({type,offer,productId,quantity,url,title,product,email,memberId}){
      const known=offer??workspace.catalog.products.find(p=>p.id===productId)
      if(type==='booking')booking=offer?{id:offer.id,memberId}:true
      else if(type==='notify')later.push(()=>cards.show('request',productRequest({el,api:workspace.api,t,product,email})))
      else if(type==='page'){
        const href=sitePage(url)
        if(!href || checking)return
        choices.push([title,'page_link:'+href],[t.stay,'sdk-stay'])
        lines.push(t.opening+' '+title+'…')
        stopPage=openPage(href,{signal,before:()=>keep()})
      }else if(type!=='add' && type!=='set')return
      else if(!known||(!shop && !own))throw Error(t.cartFailed)
      else if(shop){
        if(own)await cart.read()
        const total=type==='add'?cart.quantity(productId)+quantity:quantity
        const refused=await cart.put(known,total)
        if(refused){
          failed=true
          lines.push(refused+': '+offerName(known))
          return
        }
        later.push(()=>receipt(type==='add'?t.added:total?t.cartUpdated:t.removed,known,total))
      }else{
        const held=(await own.read()).find(line=>line.productId===productId)?.quantity??0
        const next=type==='add'?held+quantity:quantity
        await own.set(known,next)
        lines.push((type==='add'?t.added:next?t.cartUpdated:t.removed)+': '+offerName(known)+(next?' × '+next:''))
      }
    }
    async function show({type}){
      if(shop)later.push(type==='cart'?()=>cart.view():cart.checkout)
      else if(own)for(const line of await own.read()){
        const p=workspace.catalog.products.find(p=>p.id===line.productId)
        if(p)lines.push(offerName(p)+' × '+line.quantity)
      }
    }
    // Verify requested quantities before offering payment or leaving the page.
    const writes=actions.filter(({type})=>type==='add'||type==='set')
    for(const action of [...writes,...actions.filter(item=>!writes.includes(item))]){
      if(failed && ['page','cart','checkout'].includes(action.type))continue
      const named=action.offer??workspace.catalog.products.find(p=>p.id===action.productId)
      try{await (action.type==='cart'||action.type==='checkout'?show:one)(action)}
      catch{failed=true;lines.push(t.cartFailed+(named?': '+offerName(named):''))}
    }
    if(!failed && !shop && own?.checkout && actions.some(a=>['add','cart','checkout'].includes(a.type)))choices.push([t.checkout,'sdk-checkout'])
    return {booking,lines,choices,later,failed}
  }
  function keep(again=false){
    if(!native || !workspace || checking || restoring || options.sessionStorage===false)return
    const thread=native.MessageRenderer.getHistory().filter(m=>(!m.type||m.type==='text') && m.source!=='greeting')
      .map(m=>({you:m.role==='user',staff:m.source==='person',text:String(m.content||m.text||'')})).slice(-12)
    if(!thread.length && !cart?.size && !live?.active && !unlocked && !resume && !again)return
    keepVisit(workspace.visitKey,{session:workspace.api.session,cart:shop && !own?cart.items():[],coupon:cart?.applied,thread,
      open:again && isOpen(),measured:workspace.analyticsConsent,unlocked,staff:!!live?.active,cursor:live?.cursor})
  }

  // Where a link inside an answer may lead: this site, this store's own pages on the Hub, or an address from the owner's data.
  const approved=new Set()
  function trusted(raw){
    if(!raw || !URL.canParse(raw,location.href))return false
    const url=new URL(raw,location.href)
    if(!['http:','https:'].includes(url.protocol) || url.username || url.password)return false
    if(url.origin===location.origin || approved.has(url.href))return true
    return !!hub && url.origin===new URL(hub).origin &&
      (/^\/checkout\/[\w-]+$/.test(url.pathname) || ['/account/','/store/'].some(path=>url.pathname===path+options.store))
  }
  async function transport(url,{body}={}){
    const action=body?.get?.('action')
    if(signal.aborted || String(url)!==ajax)return Response.json({success:false})
    if(action==='niwa_ai_chat_queue_status' && live)return Response.json({success:true,data:{active:false,messages:[]}})
    if(action==='niwa_ai_get_product_details'){
      const product=shop?await shopfront.details(body.get('product_id')):nativeProduct(body.get('product_id'))
      return Response.json({success:!!product,product})
    }
    // The chat adds a message that arrives early to the next request. Stop writing the answer it replaces.
    if(action==='niwa_ai_chat' && body.get('steer_message'))turn?.abort()
    if(action!=='niwa_ai_chat' || !body.get('message'))return Response.json({success:false})
    if(workspace?.preview)return Response.json({success:true,data:{message:'Preview'}})
    if(locked()){showGate();return Response.json({success:true,data:{}})}
    leadForm?.close()
    const index=topic,message=body.get('message')
    if(discount && !live?.active && index===undefined){
      const answer=await discount.answer(message)
      if(answer)return Response.json({success:true,data:answer})
    }
    const managed=workspace && (index===undefined || live?.active || workspace.sharedTopics)
    let result
    if(workspace?.sharedTopics && !live?.active){
      // The site owns the visual catalog and calendar. The hub stores only its trusted topic text.
      const local=await (index===undefined?api.chat(message):api.topic(index)).catch(()=>null)
      if(signal.aborted)return Response.json({success:false})
      if(local?.private)return Response.json({success:true,data:{message:local.reply,products:[]}})
      try{
        const remote=await (index===undefined?ask(message):workspace.api.topic(index))
        result=remote.human || remote.paused || remote.replaced || !local?remote:{...local,site:true,reply:remote.reply,leadForm:remote.leadForm,actions:remote.actions}
      }catch(error){
        if(!local || live?.active || signal.aborted)throw error
        result={...local,site:true}
      }
    }else{
      try{result=await (managed?ask(message):index===undefined?api.chat(message):api.topic(index))}
      catch(error){
        // A refused question gets its reason in the chat. A lost connection keeps the original retry.
        if(!shop || !(error.status>=400 && error.status<500))throw error
        return Response.json({success:true,data:{message:error.message}})
      }
      if(!managed)result={...result,site:true}
    }
    if(signal.aborted)return Response.json({success:false})
    for(const link of managed && Array.isArray(result.links)?result.links:[])if(URL.canParse(link))approved.add(new URL(link).href)
    if(result.replaced)return Response.json({success:true,data:{}})
    if(managed)live?.sent(result.human,result.waiting)
    if(result.human)return Response.json({success:true,data:{handover:true}})
    if(result.paused)return Response.json({success:true,data:result.reply?{message:result.reply}:{handover:true}})
    const steps=workspace?await act(result.actions):{lines:[],choices:[],later:[]}
    const sent={message:(steps.failed?steps.lines:[result.reply,...steps.lines]).join('\n\n'),products:result.site?nativeCards(result.products):answerCards(result.products),
      scheduler_trigger:!shop && (result.booking===true || !!steps.booking),scheduler_team_member_id:steps.booking?.memberId}
    if(shop && steps.booking)steps.later.push(()=>book(steps.booking===true?undefined:steps.booking))
    if(shop && result.source?.text)steps.later.unshift(()=>source(result.source))
    if(steps.choices.length)Object.assign(sent,{products:[],suggestions:steps.choices.map(c=>c[0]),suggestions_codes:steps.choices.map(c=>c[1])})
    for(const work of steps.later)afterAnswer(work)
    if(!shop && !sent.scheduler_trigger && !sent.products.length && !sent.suggestions){
      sent.suggestions=unbookable?[]:[agency.bookingLabel]
      sent.suggestions_codes=unbookable?[]:['sdk-book']
      if(agency.topics.length){
        sent.suggestions.push(agency.more)
        sent.suggestions_codes.push('sdk-topics')
      }
      if(handoff && !live?.active){
        sent.suggestions.push(handoff)
        sent.suggestions_codes.push('sdk-handoff')
      }
      if(result.page && URL.canParse(result.page,location.origin)){
        const page=new URL(result.page,location.origin)
        if(page.origin===location.origin && !page.username && !page.password && !page.search && !page.hash){
          sent.suggestions.push(agency.details)
          sent.suggestions_codes.push('page_link:'+page.href)
        }
      }
    }
    if(index===undefined)leadForm?.reply(result.leadForm===true,sent.scheduler_trigger || steps.later.length || sent.products.length)
    if(leadForm && !live?.active && !sent.scheduler_trigger && !steps.choices.length && (!shop || result.leadForm)){
      sent.suggestions??=[]
      sent.suggestions_codes??=[]
      const place=result.leadForm?'unshift':'push'
      sent.suggestions[place](leadForm.label)
      sent.suggestions_codes[place]('sdk-contact')
    }
    return Response.json({success:true,data:sent})
  }
  // The merchant's own words behind an answer, with a link only to this site.
  function source({text,url}){
    const details=el('details'),origin=URL.canParse(workspace.catalog.store?.url)?new URL(workspace.catalog.store.url).origin:location.origin
    details.append(el('summary',t.source),el('p',text))
    const page=url && URL.canParse(url) && new URL(url)
    if(page && page.origin===origin && ['http:','https:'].includes(page.protocol) && !page.username && !page.password && !page.search && !page.hash){
      const link=el('a',page.host+page.pathname+' ↗','button')
      Object.assign(link,{href:page.href,target:'_blank',rel:'noopener noreferrer'})
      details.append(link)
    }
    cards.show('source-'+crypto.randomUUID(),details)
  }

  // First choices under the greeting.
  const initial={list:[],codes:[]}
  const offer=(label,code)=>{if(label){initial.list.push(label);initial.codes.push(code)}}
  if(shop){
    if(data.products.some(p=>p.kind==='product'))offer(t.browse,'sdk-browse')
    if(services().length)offer(t.book,'sdk-book')
  }else{
    if(!unbookable)offer(agency.bookingLabel,'sdk-book')
    agency.topics.forEach((label,i)=>offer(label,'sdk-topic-'+i))
  }
  const first={list:initial.list.slice(0,4),codes:initial.codes.slice(0,4)}
  if(!shop && agency.topics.length>3){first.list.push(agency.more);first.codes.push('sdk-topics')}
  const leadForm=nativeLead({workspace,host,locale,signal,style,isOpen:()=>!locked() && isOpen(),copy:options.labels && t})
  for(const list of [initial,first]){
    const add=(label,code)=>{list.list.push(label);list.codes.push(code)}
    if(!shop && handoff)add(handoff,'sdk-handoff')
    if(leadForm)add(leadForm.label,'sdk-contact')
    else if(shop && !checking)add(t.contact,'sdk-contact')
    if(shop && handoff)add(handoff,'sdk-handoff')
  }
  config.initial_suggestions=locked()?{list:[],codes:[]}:first
  const scope=startVisitor(config,transport,signal,trusted,()=>keep())
  native=scope.Niwa
  // The native renderer reports final cards once, excluding streaming previews and restored history.
  if(shop)native.Utils.trackFrontendEvent=(type,data)=>{
    if(type==='recommendation_impression')track(type,shopfront.offerId(data.product_id))
  }
  // The original view reads its labels on every draw.
  if(shop)config.labels=scope.NiwaAI.labels
  if(!shop && !workspace?.preview)calendar=mountScheduler({host,base:options.base,store:options.store,locale,options,native,config:scope.NiwaAI,data,workspace})
  nativeCards(shop?[]:data.products)
  const unbind=bindNativeCards(host,shop?undefined:()=>book())

  leadForm?.update()
  if(handoff)live=nativeHandoff({host,native,api:workspace.api,locale,signal,
    resume:resume?.session===workspace.api.session?resume:null,onActivity(active){leadForm?.onActivity(active);voice?.staff(active);keep()}})
  function showGate(){
    if(!locked() || !isOpen() || cards.get('before-chat'))return
    input.readOnly=true
    clearChoices()
    const form=contactFields({t,locale,fields:gate,submit:async fields=>{
      await workspace.api.capture({...fields,locale})
      if(!alive())return
      unlocked=true
      input.readOnly=false
      box.remove()
      config.initial_suggestions=first
      native.MessageRenderer.renderSuggestions(first.list,first.codes,true)
      keep()
      discount?.resume()
      input.focus({preventScroll:true})
    }})
    const box=cards.show('before-chat',el('strong',t.contact),form)
  }
  // The native suggestions send their label as text by default. The SDK dispatches structured codes even if two labels are identical.
  host.addEventListener('click',event=>{
    const chip=event.target.closest('.niwa-action[data-code]'),code=chip?.dataset.code
    if(!code)return
    if(code.startsWith('page_link:'))return keep()
    if(!code.startsWith('sdk-'))return
    event.preventDefault()
    event.stopPropagation()
    if(code==='sdk-stay')return stay()
    if(code==='sdk-checkout')return void own.checkout()
    if(code==='sdk-contact')return contact()
    if(code==='sdk-book')return void run(()=>book())
    if(code==='sdk-browse'||code==='sdk-more'){
      if(code==='sdk-browse')category=''
      return void run(()=>browse(code==='sdk-more'))
    }
    if(code.startsWith('sdk-category-')){
      category=workspace.catalog.commerce.categories[Number(code.slice(13))]?.id??''
      return void run(()=>browse())
    }
    workspace?.action()
    if(code==='sdk-handoff')return live?.request()
    if(code==='sdk-topics')return native.MessageRenderer.renderSuggestions(initial.list,initial.codes,true)
    const index=Number(code.slice(10))
    if(!code.startsWith('sdk-topic-') || !(index<agency.topics.length))return
    topic=index
    try{native.ChatClient.sendMessage(agency.topics[topic])}
    finally{topic=undefined}
  },{capture:true,signal})
  if(shop)host.addEventListener('click',event=>{
    const tile=event.target.closest('.niwa-product-tile')
    if(tile)shopfront.label(tile.dataset.niwaProductId)
    if(tile && !event.isTrusted)return
    const focus=event.target.closest('.niwa-product-focus')
    if(tile||focus)setTimeout(()=>{
      const exact=shopfront.chosen()?.id
      if(exact && exact!==selected)track('product_view',exact)
      if(shopfront.current())select(exact)
    },0)
    if(!event.target.closest('.niwa-product-focus__action--primary'))return
    const open=shopfront.current(),[first]=open?.group??[],exact=shopfront.chosen()
    if(!first || shopfront.imported(first) || first.kind==='product' && !exact)return
    event.preventDefault()
    event.stopPropagation()
    if(first.kind==='service')return void run(()=>book(first))
    if(!orderable(exact))return cards.show('note',el('p',t.out))
    closeProduct()
    voice?.stop()
    void run(()=>change(exact,held=>held+1,t.added))
  },{capture:true,signal})
  pill?.addEventListener('keydown',event=>{
    if(event.target===event.currentTarget && ['Enter',' '].includes(event.key) && !isOpen()){
      event.preventDefault()
      native.MorphController.open('launcher_click')
    }
  },{signal})
  window.addEventListener('niwa:morph:close',event=>{if(event.detail?.id===panel.id){stay();voice?.stop()}},{signal})

  if(shop){
    voice=visitorVoice({api:workspace.api,host,input,panels:cards,t,locale,settings:workspace.widget.voice,isOpen,
      busy:()=>locked() || native.ChatClient.isSending(),selected:subject,clientState,pollStaff:()=>live?.sent(),
      async receive(result,active){
        if(result.text?.trim())say(result.text,'user')
        if(result.human)return live?.sent(true)
        if(result.products?.length)grid(result.products)
        if(result.actions?.length){
          const {lines,choices,later,booking,failed}=await act(result.actions)
          if(!active())return
          if(failed){result.reply='';result.audio=''}
          if(result.reply)say(result.reply)
          if(lines.length)say(lines.join('\n\n'))
          if(choices.length)native.MessageRenderer.renderSuggestions(choices.map(c=>c[0]),choices.map(c=>c[1]),true)
          for(const work of later){
            if(!active())return
            await run(work)
          }
          if(!active())return
          if(booking)return run(()=>book(booking===true?undefined:booking))
          if(!failed && result.actions.some(a=>['cart','checkout','notify'].includes(a.type)))voice.stop()
        }else if(result.reply)say(result.reply)
        if(result.leadForm)return leadForm?.open(false)
        // Keep mute and hang-up reachable after every question, receipt or set of cards.
        const controls=cards.get('voice')
        if(active() && controls?.nextSibling){
          const focused=controls.shadowRoot.activeElement
          log.append(controls)
          focused?.focus({preventScroll:true})
          log.scrollTop=log.scrollHeight
        }
      }})
    workspace.whenQuiet(()=>!isOpen() && !cart.size && !turn)
    referral()
  }
  if(resume){
    restoring=true
    if(shop && !own){
      cart.fill(resume.cart)
      if(resume.coupon)cart.coupon(resume.coupon)
    }
    for(const line of resume.thread)native.MessageRenderer.addMessage(line.text,line.you?'user':'bot',
      line.staff?{source:'person',from:t.human}:{})
    restoring=false
  }
  if(shop && !own)discount=chatOffer({workspace,cart,t,locale,cards,button,alive,signal,ready:()=>!locked() && !live?.active && isOpen()})
  window.addEventListener('pagehide',()=>keep(),{signal})
  window.addEventListener('niwa:morph:open',event=>{
    if(event.detail?.id===panel.id)requestAnimationFrame(()=>{if(alive()){showGate();discount?.resume()}})
  },{signal})
  if(pill)notices=nativePrompts({host,native,workspace,locale,options,service:agency.bookingService,signal,copy:options.labels && t,discount})
  else{
    showGate()
    discount?.resume()
    host.addEventListener('focusin',()=>{
      track('chat_open')
      window.dispatchEvent(new CustomEvent('niwa:morph:opened',{detail:{id:panel.id}}))
    },{signal,once:true})
  }

  // One question before an agent referral is linked to this visit.
  function referral(){
    const link=()=>workspace.refer(workspace.catalog.products.some(p=>p.id===workspace.landing)?workspace.landing:undefined)
    if(workspace.referral==='given')return void link().catch(()=>{})
    if(workspace.referral!=='ask')return
    const hint=el('aside'),content=el('div'),yes=el('button',t.yes,'niwa-bubble-action-btn niwa-action'),no=el('button',t.no,'niwa-bubble-action-btn niwa-action')
    hint.dataset.niwaAsk=''
    yes.type=no.type='button'
    const end=()=>{hint.remove()}
    no.onclick=end
    yes.onclick=()=>link().then(end,()=>{content.replaceChildren(el('p',t.failed,'niwa-bubble-text'),no);no.textContent=t.close})
    content.append(el('p',t.track,'niwa-bubble-text'),yes,no)
    hint.append(content)
    // Next to an open chat the question belongs inside it.
    function inside(){
      hint.remove()
      const row=el('div','','actions'),text=el('p',t.track)
      yes.className='primary'
      no.className=''
      row.append(yes,no)
      const card=cards.show('ask',text,row)
      no.onclick=card.remove
      yes.onclick=()=>link().then(card.remove,()=>{text.textContent=t.failed;yes.remove();no.textContent=t.close})
    }
    if(!pill)return inside()
    const place=bubble({host,hint,content,signal})
    host.insertBefore(hint,panel)
    place()
    window.addEventListener('niwa:morph:open',event=>{
      if(event.detail?.id===panel.id && hint.isConnected)inside()
    },{signal})
  }

  // While it is open the chat is a dialog with a name, and the message field is no longer inside a button.
  const buttonName=pill?.getAttribute('aria-label')
  function describe(open){
    if(open){
      panel.setAttribute('role','dialog')
      panel.setAttribute('aria-label','Niwa AI')
      for(const name of ['role','tabindex','aria-label'])pill.removeAttribute(name)
      return
    }
    panel.removeAttribute('role')
    panel.removeAttribute('aria-label')
    pill.setAttribute('role','button')
    pill.setAttribute('aria-label',buttonName)
    pill.tabIndex=0
    if(panel.contains(document.activeElement))pill.focus({preventScroll:true})
  }
  if(pill)for(const name of ['open','close'])window.addEventListener('niwa:morph:'+name,event=>{if(event.detail?.id===panel.id)describe(name==='open')},{signal})

  let visited=false
  async function land(id=workspace.landing){
    if(!id)return workspace.refresh().then(()=>cart.adopt(),()=>{})
    const service=services().find(p=>p.id===id)
    return service && workspace.proposal?book(service):openProduct(id)
  }
  // The first opening continues with the offer in the page address, whether the launcher, a prompt or the site opened the chat.
  if(shop)window.addEventListener('niwa:morph:open',event=>{
    if(event.detail?.id!==panel.id)return
    // A time held for payment comes back with the chat.
    if(visited)return void [...calendars.values()].find(c=>c.pending())?.open()
    visited=true
    void run(land)
  },{signal})
  async function open(id){
    if(host.hidden)return
    const first=!visited
    visited=true
    if(!isOpen())native.MorphController.open('launcher_click')
    if(shop && id!==null)return land(id||(first?undefined:''))
  }
  return {
    open,close(){voice?.stop();native.MorphController.close()},
    keep,
    renew(){select(workspace?.landing);if(!isOpen())visited=false},
    openBooking:id=>{notices?.stop();return run(()=>book(id,!shop))},
    async restore(token){
      if(!shop)return
      visited=true
      if(!isOpen())native.MorphController.open('launcher_click')
      await cart.restore(token)
    },
    destroy(){
      turn?.abort()
      native.MorphController.close()
      voice?.destroy()
      calendar?.()
      for(const end of calendars.values())end()
      native.Scheduler?.destroy?.()
      unbind?.()
    }
  }
}
