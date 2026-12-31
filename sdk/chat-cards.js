import {priceLabel} from './api.js'
import {orderable} from './availability.js'
import {groupOffers} from './offers.js'

const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')

/** A free service says so. Every other price keeps the currency and the visitor's number format. */
export function cost(p,locale,t){
  if(p.price)return priceLabel(p,locale)
  const time=p.durationMinutes && new Intl.NumberFormat(locale,{style:'unit',unit:'minute',unitDisplay:'short'}).format(p.durationMinutes)
  return [t.free,time].filter(Boolean).join(' · ')
}

function web(raw,base){
  if(!raw || !URL.canParse(raw,base))return ''
  const url=new URL(raw,base)
  return !url.username && !url.password && (url.protocol==='https:' || [new URL(base).origin,location.origin].includes(url.origin))?url.href:''
}
// A product without a picture still shows its name on the tile.
function nameTile(title){
  const words=title.split(/\s+/),lines=['']
  for(const word of words){
    if((lines.at(-1)+' '+word).length>13 && lines.at(-1) && lines.length<4)lines.push(word)
    else lines[lines.length-1]=(lines.at(-1)+' '+word).trim()
  }
  const top=150-(lines.length-1)*17
  return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#e9ebf3"/>'+
    '<g font-family="system-ui,sans-serif" font-size="28" font-weight="600" fill="#2a2c3f" text-anchor="middle">'+
    lines.map((line,i)=>'<text x="150" y="'+(top+i*34)+'">'+escape(line)+'</text>').join('')+'</g></svg>')
}

// The Hub keeps one row per exact choice. The original product view expects one product with options,
// so each group becomes a card and every option leads back to one exact offer.
export function shopCards({t,locale,base,siteCart,config,panelRoot,related}){
  const cards=new Map(),revisions=new Map()
  const imported=p=>p.source && p.source!=='native' && !siteCart
  function discount(p){
    if(!p.price || !(p.regularPrice>p.price) || p.saleEndsAt && Date.parse(p.saleEndsAt)<=Date.now())return {}
    const percent=Math.round(100*(p.regularPrice-p.price)/p.regularPrice)
    return {oldPrice:escape(priceLabel({...p,price:p.regularPrice},locale)),discount_percent:percent,badge:percent?'-'+percent+'%':''}
  }
  function card(group){
    const [first]=group,key=first.variant?.groupId??first.id
    const state=JSON.stringify(group.map(p=>[p.id,p.price,p.regularPrice,p.saleEndsAt,p.stock,p.backorders]))
    if(revisions.get(key)?.state!==state)revisions.set(key,{state,n:(revisions.get(key)?.n??0)+1})
    const id=key+'~'+revisions.get(key).n
    const names=first.variant?.options.map(o=>o.name)??[]
    const value=(p,name)=>p.variant.options.find(o=>o.name===name)?.value
    const prices=group.map(p=>p.price),low=Math.min(...prices),high=Math.max(...prices)
    const image=web(first.image,base)||nameTile(first.title)
    const result={id,name:first.title,short_desc:first.description||'',image,url:web(first.url,location.href),
      ...(low===high && group.every(p=>p.regularPrice===first.regularPrice)?discount(first):{}),
      price:escape(low===high?cost(first,locale,t):priceLabel({...first,price:low},locale)+' – '+priceLabel({...first,price:high},locale)),
      in_stock:group.some(orderable),purchasable:first.kind==='product' && !imported(first),hasOptions:names.length>0,
      meta:group.some(p=>p.stock>0)?'':group.some(orderable)?t.backorder:t.out,
      attributes:names.map((name,i)=>({attribute:'o'+i,label:name,choices:[...new Set(group.map(p=>value(p,name)))].map(v=>({value:v,
        label:group.some(p=>value(p,name)===v && p.stock>0)?v:v+' · '+(group.some(p=>value(p,name)===v && orderable(p))?t.backorder:t.out)}))})),
      variations:group.filter(p=>p.variant).map((p,i)=>({id:i+1,attributes:Object.fromEntries(names.map((name,k)=>['o'+k,value(p,name)])),
        price:escape(cost(p,locale,t)),...discount(p),image:web(p.image,base)||image,in_stock:orderable(p)}))}
    cards.set(id,{group,names,value,data:result})
    return result
  }
  const focus=()=>panelRoot.querySelector('.niwa-product-focus.is-visible:not([hidden])')
  function current(){
    const node=focus(),id=node?.querySelector('.niwa-product-focus__favorite')?.dataset.niwaWishlistId
    return node && cards.get(id) && {node,...cards.get(id)}
  }
  // The offer behind the open product view: the only one, or the one all pressed options describe.
  function chosen(){
    const open=current()
    if(!open)return
    if(!open.names.length)return open.group[0]
    const picked={}
    for(const button of open.node.querySelectorAll('.niwa-product-variation[aria-pressed=true]'))Object.assign(picked,button._niwaVariation?.attributes)
    for(const group of open.node.querySelectorAll('.niwa-product-option-group')){
      const buttons=[...group.querySelectorAll('.niwa-product-option')],on=buttons.find(b=>b.getAttribute('aria-pressed')==='true')
      if(buttons[0])picked[buttons[0]._niwaAttribute]=on?._niwaValue
    }
    return open.group.find(p=>open.names.every((name,i)=>open.value(p,name)===picked['o'+i]))
  }
  return {
    cards:offers=>groupOffers(offers||[]).map(card),
    offerId:id=>cards.get(id)?.group[0]?.id,
    async details(id){
      const item=cards.get(id)
      if(!item)return
      const offers=related?await related(item.group[0].id).catch(()=>[]):[]
      return {...item.data,related_products:groupOffers(offers).slice(0,8).map(card)}
    },
    current,chosen,imported,
    /** The main button of a product view says what it does for this product. */
    label(id){
      const first=cards.get(id)?.group[0]
      if(first)config.labels.catalog_cta=first.kind==='service'?t.book:t.details
    },
    find:id=>[...cards].reverse().find(([,c])=>c.group.some(p=>p.id===id||p.variant?.groupId===id))?.[0]
  }
}
