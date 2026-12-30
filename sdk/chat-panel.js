import {leadStyle} from './native-lead-style.js'
import {styleSheet} from './style-sheet.js'

export function el(tag,text,className){
  const node=document.createElement(tag)
  if(text)node.textContent=text
  if(className)node.className=className
  return node
}

export const pillSpacing=`--r:calc(var(--py) + .5lh);border-radius:var(--r);padding:var(--py) calc(var(--px) + var(--r) * (1 - pi / 4))`
const cartStyle=`
:host{display:block!important;box-sizing:border-box!important;width:100%!important;max-width:none!important;padding:0 12px!important;margin:2px 0 8px!important;background:none!important;border:0!important}
section,.row,.delivery,.reminder{margin:0}
section{display:grid;gap:12px;padding:14px;border:0;border-radius:18px;background:var(--niwa-product-panel-bg,#fff);backdrop-filter:blur(18px)}
.row button::before,.row button::after{content:none}
button,a.button,.row button{width:auto;height:auto;min-height:36px;--py:max(.5em,18px - .5lh);--px:1em;${pillSpacing};border:0;background:var(--niwa-product-control-bg,#fff);color:inherit;font:600 12.5px/1.3 var(--niwa-font-family,system-ui);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
button.primary{background:#5542bf;color:#fff}
.solid button.primary{background:var(--niwa-product-primary-bg);color:var(--niwa-product-primary-text)}
button:disabled{opacity:.55;cursor:default}
strong{font-weight:650}
p{margin:0;color:var(--niwa-product-muted,currentColor)}
.line{display:grid;grid-template-columns:44px 1fr auto;gap:4px 12px;align-items:center}
.line img{width:44px;height:44px;margin:0;object-fit:cover;border-radius:10px;grid-row:span 2}
.line .steps{display:flex;align-items:center;gap:10px;grid-column:2/4}
.line .steps button{width:30px;height:30px;min-height:0;padding:0;border-radius:50%;font-size:15px}
.actions{display:flex;flex-wrap:wrap;gap:8px}
.delivery{display:grid;gap:10px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent);padding-top:12px}
.delivery label{display:grid;gap:6px}
.delivery .row:last-child{font-weight:700}
.delivery .promo{display:flex;gap:8px}
.delivery .promo input{flex:1}
.delivery .promo-list{display:flex;flex-wrap:wrap;gap:6px}
.reminder{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.reminder details,.reminder p{width:100%}
section:has(>.voice[hidden]:only-child){display:none}
summary{cursor:pointer;font-weight:600}
input::placeholder{color:inherit;opacity:.7}
.voice{display:grid;gap:10px}
.voice .row{justify-content:flex-end;gap:10px}
.voice meter{flex:1;max-width:110px}
.voice button svg{width:18px;height:18px}
.voice .voice-button{width:36px;height:36px;padding:0;border-radius:50%;flex:none}
.voice .voice-end{background:#b32140;color:#fff}
`

// Cart, forms and receipts are cards in the conversation. Each one lands at the end, after the message that caused it.
export function panels(host,signal){
  const log=host.querySelector('[role=log]'),open=new Map()
  signal.addEventListener('abort',()=>{for(const node of open.values())node.remove();open.clear()},{once:true})
  function reveal(node){
    const box=node.getBoundingClientRect(),view=log.getBoundingClientRect()
    if(box.height>view.height)log.scrollTop+=box.top-view.top-8
    else if(box.bottom>view.bottom)log.scrollTop+=box.bottom-view.bottom+8
    else if(box.top<view.top)log.scrollTop+=box.top-view.top-8
  }
  function show(kind,...content){
    open.get(kind)?.remove()
    const node=el('div'),root=node.attachShadow({mode:'open'}),card=el('section','',host.dataset.niwaTheme?.startsWith('static-')?'solid':'')
    node.dataset.niwaPanel=kind
    node.setAttribute('data-clarity-mask','true')
    card.append(...content)
    styleSheet(root,leadStyle+cartStyle)
    root.append(card)
    log.append(node)
    open.set(kind,node)
    reveal(node)
    requestAnimationFrame(()=>{if(node.isConnected)reveal(node)})
    // The total and the payment button stay in view while prices load, until the visitor scrolls.
    function follow(){
      const stop=new AbortController(),pin=()=>{
        const over=node.getBoundingClientRect().bottom-log.getBoundingClientRect().bottom
        if(over>0)log.scrollTop+=over+8
      }
      const watch=new ResizeObserver(pin)
      watch.observe(card)
      stop.signal.addEventListener('abort',()=>watch.disconnect(),{once:true})
      for(const event of ['wheel','touchmove','pointerdown','keydown'])log.addEventListener(event,()=>stop.abort(),{signal:stop.signal,passive:true})
      signal.addEventListener('abort',()=>stop.abort(),{signal:stop.signal})
      pin()
    }
    return {node,card,follow,remove(){node.remove();if(open.get(kind)===node)open.delete(kind)},reveal:()=>reveal(node)}
  }
  return {show,log,get:kind=>open.get(kind)?.isConnected?open.get(kind):undefined}
}
