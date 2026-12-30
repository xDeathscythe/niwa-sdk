import {prompts} from './engagement.js'
import {labels} from './labels.js'
import {styleSheet} from './style-sheet.js'
import {visitorPage} from './visitor-page.js'

const make=tag=>document.createElement(tag)

const css=`
    .niwa-widget .niwa-attention-bubble{box-sizing:border-box;max-width:calc(100vw - 32px);overflow:auto;overscroll-behavior:contain;text-align:start}
    .niwa-widget .niwa-attention-bubble .niwa-bubble-text{display:block;width:100%;padding:0;margin:0;text-align:start;line-height:1.5;font-weight:500;border:none;background:transparent;overflow-wrap:anywhere}
    .niwa-widget .niwa-attention-bubble .niwa-bubble-action-btn{margin-top:10px;min-height:36px;padding:7px 12px;border-radius:12px;white-space:normal;overflow-wrap:anywhere}
    .niwa-widget .niwa-attention-bubble .niwa-bubble-action-btn+.niwa-bubble-action-btn{margin-inline-start:8px}
    .niwa-widget .niwa-attention-bubble .niwa-bubble-close{width:30px;height:30px;top:9px;right:8px;display:inline-grid;place-items:center;padding:0;line-height:1}
    .niwa-widget .niwa-attention-bubble:hover,.niwa-widget .niwa-attention-bubble .niwa-bubble-close:hover{transform:none}
    .niwa-widget .niwa-attention-bubble[data-niwa-theme=light] :is(.niwa-bubble-text,.niwa-bubble-close){color:#292a3d}
    .niwa-widget .niwa-attention-bubble .niwa-bubble-close svg{display:block;width:16px;height:16px;margin:0}
    .niwa-widget .niwa-attention-bubble [hidden]{display:none!important}
    .niwa-widget .niwa-attention-bubble>div>:is(img,video){display:block;max-height:24vh;width:100%;object-fit:contain;border-radius:10px;margin-bottom:10px}
    .niwa-widget[dir=rtl] .niwa-attention-bubble{padding:14px 16px 16px 42px;text-align:start!important}
    .niwa-widget[dir=rtl] .niwa-attention-bubble .niwa-bubble-close{left:8px;right:auto}
    .niwa-widget .niwa-attention-bubble button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
  `
/** The original Niwa bubble next to the closed launcher. Returns the function that places it. */
export function bubble({host,hint,content,signal}){
  const panel=host.querySelector('.niwa-morph,.niwa-center')
  if(!('niwaBubble' in host.dataset)){
    host.dataset.niwaBubble=''
    const skin=styleSheet(document,css)
    signal.addEventListener('abort',()=>skin.remove(),{once:true})
  }
  hint.className='niwa-attention-bubble niwa-bubble-visible'
  hint.dataset.niwaTheme=host.dataset.niwaTheme
  const title=make('div'),portrait=make('span'),name=make('span')
  title.className='niwa-bubble-header'
  name.className='niwa-bubble-title'
  name.textContent='Niwa AI'
  const avatar=host.querySelector('.niwa-welcome__icon img')
  if(avatar){
    portrait.className='niwa-bubble-avatar'
    portrait.append(avatar.cloneNode())
    title.append(portrait)
  }
  title.append(name)
  content.prepend(title)
  const position=()=>{
    if(!hint.isConnected)return
    const rect=panel.getBoundingClientRect()
    const left=Math.min(innerWidth-hint.offsetWidth-16,Math.max(16,rect.left+(rect.width-hint.offsetWidth)/2))
    hint.style.left=Math.round(left)+'px'
    const above=rect.top>innerHeight-rect.bottom
    hint.style.top=above?'auto':Math.round(rect.bottom+10)+'px'
    hint.style.bottom=above?Math.round(innerHeight-rect.top+10)+'px':'auto'
    hint.style.maxHeight=Math.max(64,(above?rect.top:innerHeight-rect.bottom)-26)+'px'
  }
  window.addEventListener('resize',position,{signal})
  return position
}

// The booking widget uses the original Niwa bubble styles and launcher. The shared
// prompt engine owns timing, page rules, cooldown and opt-in event reporting.
export function nativePrompts({host,native,workspace,locale,options,service,signal,copy,discount}){
  if(!workspace || workspace.checking && !workspace.preview)return
  const prefs=workspace.presentation
  if(!prefs.attention?.enabled && !prefs.leave?.enabled)return
  const panel=host.querySelector('.niwa-morph,.niwa-center')
  const input=panel.querySelector('textarea')
  copy??=labels[locale.toLowerCase().split('-')[0]]||labels.en
  let current,ended=false
  function present({hint,content,accept,action,close,signal}){
    accept.type=action.type=close.type='button'
    accept.className='niwa-bubble-text'
    action.className='niwa-bubble-action-btn niwa-action'
    close.className='niwa-bubble-close'
    close.append(panel.querySelector('.niwa-morph__close svg,.niwa-center__close svg').cloneNode(true))
    return bubble({host,hint,content,signal})
  }
  function stop(){
    ended=true
    current?.dismiss()
  }
  function start(){
    if(ended || current?.dismissed)return
    current?.dismiss()
    current=undefined
    if(!workspace.toolsVisible())return
    const selected=new URLSearchParams(location.search).get('niwa_offer')
    const selectedId=workspace.landing||visitorPage(workspace.catalog,workspace.widget,location.href).productId
    const product=workspace.shop?workspace.catalog.products.find(p=>p.id===selectedId):
      selected===service?workspace.catalog.products.find(p=>p.id===service && p.kind==='service'):null
    current=prompts({root:host,launch:panel,el:make,base:options.workspaceBase,store:options.store,
      labels:()=>copy,present,track:workspace.api.track,discount,
      productPrompt:productId=>workspace.api.productPrompt(productId,locale),
      canShow:()=>workspace.toolsVisible() && !native.MorphController.isOpen() &&
        !host.querySelector('[data-niwa-lead],[data-niwa-ask]') && !document.querySelector('.niwa-booking-overlay') && !!panel.getClientRects().length,
      open:draft=>{
        if(!workspace.toolsVisible())return
        native.MorphController.open('launcher_click')
        if(draft && !input.value){
          input.value=draft
          input.dispatchEvent(new Event('input',{bubbles:true}))
        }
      }})
    current.start(prefs,product,workspace.catalog.commerce?.categories)
  }
  window.addEventListener('niwa:morph:open',e=>{if(e.detail?.id!==panel.id)return
    // A shop may still remind the visitor of the cart after the chat closes.
    if(workspace.shop)current?.hide()
    else stop()},{signal})
  signal.addEventListener('abort',stop,{once:true})
  workspace.onPageChange(start)
  start()
  return {stop,cart:empty=>current?.cart(empty)}
}

