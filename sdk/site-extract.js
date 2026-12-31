// Parse anonymous public markup only. Neither the server nor the installer executes page scripts here.
import {parse} from 'parse5'

const ignored=new Set(['script','style','noscript','template','svg','math','canvas','iframe','object','embed','video','audio',
  'dialog','form','input','textarea','select','option','datalist','output','code','pre','address'])
const controls=new Set(['textbox','dialog','alertdialog','log','form','search','listbox','combobox','grid','menu','menubar'])
const normalize=s=>(s||'').replace(/\s+/gu,' ').trim()
const sensitive=s=>/[@<>\p{Cc}\p{Bidi_Control}]|(?:\p{Nd}[\s()+.-]*){9}|[\w-]{40,}|:\/\//u.test(s.normalize('NFKC'))
export function publicLine(value,limit){
  const s=normalize(value)
  return !s||sensitive(s)?'':s.slice(0,limit).trim()
}

export function sitePath(input,origin){
  if(typeof input!=='string'||input.length>800||/[?#\\\p{Cc}]/u.test(input))return
  const url=URL.parse(input,origin)
  if(!url||url.origin!==new URL(origin).origin||url.username||url.password||!['http:','https:'].includes(url.protocol))return
  let path
  try{path=decodeURIComponent(url.pathname)}catch{return}
  if(!path||path.length>255||path.includes('//')||/%2f/i.test(input)||sensitive(path)||
    !/^\/[\p{L}\p{M}\p{N}._~/-]*$/u.test(path))return
  return url.pathname
}

export function robotDirectives(value){
  const flags=new Set((value||'').toLowerCase().split(/[\s,;]+/))
  return {
    index:!['none','noindex','nosnippet','noai','noarchive','max-snippet:0'].some(k=>flags.has(k)),
    follow:!flags.has('nofollow')&&!flags.has('none')
  }
}

// Read declared catalog entries as data. Never turn descriptive prices into a payable quote.
function schemaOffers(script,url,rows){
  if(rows.length>=30||script.length>131072)return
  const each=value=>Array.isArray(value)?value:[value]
  function visit(node,depth){
    if(depth>8||!node||typeof node!=='object'||rows.length>=30)return
    if(Array.isArray(node)){for(const item of node)visit(item,depth+1);return}
    const type=each(node['@type']).find(v=>v==='Service'||v==='Product')
    if(type&&typeof node.name==='string'){
      const title=publicLine(node.name,140),path=sitePath(node.url??url,url)
      if(title&&path){
        const description=typeof node.description==='string'?publicLine(node.description,400):''
        const offer=node.offers
        const priceLabel=offer && typeof offer.priceCurrency==='string' && /^[A-Z]{3}$/.test(offer.priceCurrency) &&
          ['string','number'].includes(typeof offer.price) && /^\d{1,8}(?:[.]\d{1,4})?$/.test(offer.price)
          ?offer.price+' '+offer.priceCurrency:''
        rows.push({title,description,priceLabel,url:new URL(path,url).href,kind:type==='Product'?'product':'service'})
      }
    }
    for(const key of ['@graph','mainEntity','itemListElement','item','itemOffered','offers','makesOffer','hasOfferCatalog'])if(node[key])visit(node[key],depth+1)
  }
  try{visit(JSON.parse(script),0)}catch{}
}

export function extractSitePage(html,url,sections){
  const {origin}=new URL(url)
  const path=sitePath(url,origin)
  if(!path)return null
  const page={path,title:'',description:'',headings:[],text:[],actions:[]}
  const navigation=new Set(),bodyLinks=new Set()
  const root=parse(html)
  const hints=[],declared=[]
  // React streams completed Suspense content in a hidden transport container.
  // Require both a visible boundary and its matching completion marker. Never run the script.
  const boundaries=new Set(),completed=new Set()
  for(const [,key] of html.matchAll(/\$RC\("B:([\da-f]+)","S:\1"\)/g))completed.add('B:'+key)
  let start=root
  function add(list,s,length,max){
    const line=publicLine(s,length)
    if(list.length<max&&line&&!list.includes(line))list.push(line)
  }
  function walk(node,nav=false,footer=false,depth=0){
    if(node.nodeName==='#text')return node.value
    const tag=node.tagName
    if(tag==='template' && completed.size){
      const id=node.attrs?.find(a=>a.name==='id')?.value
      if(completed.has(id))boundaries.add('S:'+id.slice(2))
    }
    if(depth>80||ignored.has(tag)&&tag!=='script')return ''
    const a=Object.fromEntries((node.attrs||[]).map(({name,value})=>[name,value]))
    if(('hidden' in a && !(tag==='div' && boundaries.delete(a.id))) || 'inert' in a || 'data-nosnippet' in a || 'data-niwa-private' in a || 'data-niwa' in a ||
      'contenteditable' in a || a['aria-hidden']==='true'||controls.has(a.role)||
      /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(a.style||''))return ''
    if(tag==='script'){
      if(a.type?.toLowerCase()==='application/ld+json')schemaOffers(node.childNodes?.[0]?.value||'',url,declared)
      return ''
    }
    if(tag==='meta'){
      const key=(a.name||a.property||'').toLowerCase()
      if(key==='robots'||key==='niwasite')hints.push(a.content)
      if(key==='description'||key==='og:description'&&!page.description)page.description=publicLine(a.content,480)
      if(key==='og:title'&&!page.title)page.title=publicLine(a.content,220)
    }
    if('data-niwa-public' in a && start===root)start=node
    const menu=nav||tag==='nav'||a.role==='navigation'
    const end=footer||tag==='footer'||a.role==='contentinfo'
    const s=(node.childNodes||[]).map(child=>walk(child,menu,end,depth+1)).join(tag==='p'?'':' ')
    if(tag==='title')page.title=publicLine(s,220)
    if(tag==='a'&&a.href && !('download' in a) && !/(?:^|\s)(?:nofollow|ugc|sponsored)(?:\s|$)/i.test(a.rel||'')){
      const target=sitePath(a.href,url)
      if(target && target!==path && !end)(menu?navigation:bodyLinks).add(origin+target)
    }
    if(!menu&&!end){
      if(tag==='h1' && !page.h1)page.h1=publicLine(s,220)
      if(['h1','h2','h3'].includes(tag)||a.role==='heading'){
        add(page.headings,s,220,10)
        const heading=sections&&publicLine(s,220)
        if(heading&&sections.length<30)sections.push({heading,body:''})
      }
      if(['p','li','blockquote','figcaption','dt','dd'].includes(tag)){
        add(page.text,s,400,40)
        const line=sections&&publicLine(s,3000)
        if(line){
          if(!sections.length)sections.push({heading:'',body:''})
          const section=sections.at(-1)
          if(!section.body.endsWith(line))section.body=(section.body?section.body+'\n\n'+line:line).slice(0,3000)
        }
      }
      if(tag==='button'||a.role==='button'||(tag==='a'&&a.href&&sitePath(a.href,url)))add(page.actions,s,100,8)
    }
    return s
  }
  walk(root)
  const flags=robotDirectives(hints.join(' '))
  if(!flags.index)return null
  if(start!==root){
    delete page.h1
    page.title=page.description=''
    page.headings=[];page.text=[];page.actions=[]
    navigation.clear();bodyLinks.clear();declared.length=0
    if(sections)sections.length=0
    walk(start)
  }
  return {page,...(declared.length&&{declared}),follow:flags.follow,links:flags.follow?[...new Set([...navigation,...bodyLinks])].slice(0,32):[]}
}
