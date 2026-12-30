import {offerName} from './offers.js'

// Page-local timers. Only a visitor can send a suggested reply.
export function prompts({root,launch,el,base,store,labels,canShow,open,track,present,discount,productPrompt}) {
  const timers = new Set()
  const listeners = new AbortController()
  const hint = el('aside','','hint')
  const accept = el('button')
  const close = el('button','×')
  const action = el('button')
  const content = el('div')
  hint.setAttribute('aria-live','polite')
  content.append(accept,action)
  hint.append(content,close)
  const place=present?.({hint,content,accept,action,close,signal:listeners.signal})
  let inactive, exit, cartTimer, muted = false, cartPrompt = false

  function later(ms,action) {
    if (!Number.isFinite(ms) || ms < 0 || ms > 2147483647) return
    const id = setTimeout(() => {timers.delete(id); action()},ms)
    timers.add(id)
    return id
  }
  let actionTimer, artwork, exitSettings, prompted=false
  function beginExit(){
    if(prompted)return false
    const {test_mode,cooldown_minutes}=exitSettings
    if(!test_mode && Number.isInteger(cooldown_minutes) && cooldown_minutes>0){
      const key='niwa:exit:'+new URL(base).origin+'/'+store
      const now=Date.now()
      try {
        const until=Number(localStorage.getItem(key))
        if(until>now && until-now<=86400000)return false
        // One expiration time per merchant. No session ID, page address or message content.
        localStorage.setItem(key,String(now+Math.min(1440,cooldown_minutes)*60000))
      }catch{ /* Storage denied. Keep the one-per-mount limit. */ }
    }
    prompted=true
    return true
  }
  function removeArt() {
    if (!artwork) return
    if (artwork.tagName==='VIDEO') {
      artwork.pause()
      artwork.removeAttribute('src')
      artwork.load()
    }
    artwork.remove()
    artwork=undefined
  }
  function hide() {
    removeArt()
    hint.remove()
  }
  function showArt(media) {
    if (!media?.url || !URL.canParse(media.url)) return
    const url=new URL(media.url)
    if (url.username || url.password || (url.protocol!=='https:' && url.origin!==new URL(base).origin)) return
    const video=media.type==='video'
    if (!video && media.type!=='image') return
    const node=el(video?'video':'img')
    if (video) {
      node.controls=true
      node.preload='none'
      node.playsInline=true
      if (media.alt) node.setAttribute('aria-label',media.alt)
    } else {
      node.alt=media.alt||''
      node.referrerPolicy='no-referrer'
    }
    node.onerror=()=>{if(artwork===node)removeArt()}
    artwork=node
    node.src=url.href
    content.prepend(node)
  }
  function show(message,rule,leaving = false) {
    if (!message || muted || !canShow() || document.hidden) return
    if(leaving ? !beginExit() : prompted && hint.isConnected)return
    clearTimeout(actionTimer)
    timers.delete(actionTimer)
    removeArt()
    if(leaving)showArt(exitSettings.media)
    accept.textContent = message
    accept.onclick = () => {
      track(leaving ? 'exit_opened' : 'bubble_clicked')
      hide()
      open()
      if(rule?.is_cb_mini)discount.show(true,message)
    }
    action.hidden = true
    if (rule?.button_text) {
      action.textContent = rule.button_text
      action.onclick = () => {
        track('action_button_clicked')
        hide()
        open(rule.button_reply_text || rule.button_text)
        if(rule.is_cb_mini)discount.show(true,message)
      }
      actionTimer = later((rule.button_timeout || 5)*1000,() => {action.hidden = false})
    }
    close.setAttribute('aria-label',labels().close)
    root.insertBefore(hint,launch)
    place?.()
    track(leaving ? 'exit_shown' : 'bubble_shown')
  }
  function dismiss() {
    hide()
    muted = true
    for (const id of timers) clearTimeout(id)
    timers.clear()
    listeners.abort()
  }
  close.onclick = dismiss
  function start({attention:ac,leave},product,categories=[]) {
    const productId = product?.id
    const format = text => product && text ? text.split('{product}').join(offerName(product)) : text
    const idle = []
    const on = (event,fn) => document.addEventListener(event,fn,{signal:listeners.signal,passive:true})
    const current = new URL(location.pathname,location.origin)
    const matches = rule => {
      if (!rule.url) return false
      // The merchant's URL rule is evaluated locally. Query parameters never enter the page context.
      if (rule.match_type === 'regex') {
        try {
          const pattern = new RegExp(rule.url, 'i')
          return pattern.test(current.href) || pattern.test(current.pathname)
        } catch { return false }
      }
      if (rule.match_type === 'contains') return Boolean(rule.url) && current.href.includes(rule.url)
      if (!rule.url || !URL.canParse(rule.url,location.origin)) return false
      const target = new URL(rule.url,location.origin)
      return target.origin === current.origin && !target.search && target.pathname === current.pathname
    }
    if (ac?.enabled && !ac.admin_test_mode &&
        !ac.ignore_pages?.some(r => r.enabled && matches(r))) {
      if (ac.welcome_enabled) later(800,() => show(format(ac.welcome_message)))
      if (ac.wakeup_enabled) idle.push([ac.wakeup_timeout * 1000,format(ac.wakeup_message)])
      if (ac.objection_slayer_enabled) {
        const rules = (ac.objection_slayers || []).filter(rule => rule.message && (!rule.is_cb_mini || discount))
        const first = type => rules.filter(type).sort((a,b) => a.priority-b.priority)[0]
        const chosen = (productId && first(r => r.type === 'target' && r.target === 'product' && r.target_id === productId))
          || (productId && first(r => r.type === 'target' && r.target === 'category' &&
            categories.some(c=>c.id===r.target_id && c.productIds.includes(productId))))
          || first(r => !r.is_cb_mini && r.type === 'url' && matches(r))
        if (chosen) later(chosen.timeout * 1000,() => show(format(chosen.message),chosen))
        else if (productId && ac.nudge_os1_enabled) {
          const delay=ac.nudge_timeout*1000
          let message
          if(ac.nudge_os1_ai_enabled && productPrompt)later(Math.max(0,delay-4000),async()=>{
            if(!canShow() || document.hidden)return
            try{message=(await productPrompt(productId)).message}catch{/* Keep the merchant's message. */}
          })
          later(delay,()=>show(message||format(ac.nudge_sitewide_message)))
        }
        for (const rule of rules) {
          if (productId && rule.type==='all_products' || rule.type==='all_pages' || rule.is_cb_mini && rule.type==='url' && matches(rule))
            later(rule.timeout * 1000,() => show(format(rule.message),rule))
        }
      }
      if (ac.checkout_incentive_enabled) cartPrompt = ac
    }
    if (leave?.enabled && !leave.admin_test_mode && leave.message_text &&
        !(leave.disable_on_mobile && matchMedia('(max-width:767px), (pointer:coarse)').matches)) {
      exitSettings=leave
      if (leave.trigger_type !== 'exit_intent') idle.push([leave.inactivity_timeout*1000+leave.open_delay,format(leave.message_text),true])
      if (leave.trigger_type !== 'inactivity') {
        on('mouseleave',event => {
          if (event.clientY <= 0 && !exit) exit = later(leave.open_delay,() => show(format(leave.message_text),null,true))
        })
        on('mouseenter',() => {clearTimeout(exit); timers.delete(exit); exit = undefined})
      }
    }
    if (idle.length) {
      const reset = () => {
        if (inactive) for (const id of inactive) {clearTimeout(id); timers.delete(id)}
        inactive = idle.map(([ms,message,leaving]) => later(ms,() => show(message,null,leaving)))
      }
      for (const event of ['pointerdown','keydown','scroll','visibilitychange']) on(event,reset)
      reset()
    }
  }
  return {
    start,dismiss,hide,
    get dismissed(){return muted},
    cart(isEmpty) {
      if (!cartPrompt || muted) return
      clearTimeout(cartTimer)
      timers.delete(cartTimer)
      cartTimer = later(cartPrompt.checkout_incentive_timeout * 1000,() => {
        if (!isEmpty()) show(cartPrompt.checkout_incentive_message)
      })
    }
  }
}
