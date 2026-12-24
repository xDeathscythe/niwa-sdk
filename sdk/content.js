const storeId=/^[a-z0-9][a-z0-9_-]{0,62}$/
const address=/^[\p{L}\p{N}][\p{L}\p{N}\p{M}-]{0,95}$/u
const permitted=value=>{
  const url=URL.parse(value)
  return url?.origin===value && (url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))
}

// This API never needs an owner token. Fetch only the last approved snapshot and fail closed on withdrawal.
export async function publishedContent({base,store,slug,origin=globalThis.location?.origin,signal}){
  if(!permitted(base)||!permitted(origin)||!storeId.test(store)||!address.test(slug))throw Error('Invalid content source.')
  const path=base+'/api/stores/'+store+'/content/'+encodeURIComponent(slug)
  const res=await fetch(path,{redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    signal:signal?AbortSignal.any([signal,AbortSignal.timeout(6000)]):AbortSignal.timeout(6000)})
  if(res.status===404||res.status===402)return null
  if(!res.ok||res.redirected||res.url!==path||res.headers.get('content-type')?.split(';')[0]!=='application/json')
    throw Error('Public content is unavailable.')
  const doc=await res.json()
  const link=URL.parse(doc.target)
  if(doc.storeId!==store || doc.slug!==slug || doc.origin!==origin || link?.origin!==origin || link.username || link.password)
    throw Error('Content does not belong to this website.')
  return doc
}

// Site designers choose containers. Niwa only writes plain text and the verified same-origin link.
export function mountContent(root,options){
  let active,disposed=false
  const nodes=Array.from(root.querySelectorAll('[data-niwa-field]')).filter(node=>
    node.closest('[data-niwa-page]')===root && ['H1','H2','H3','H4','P','SPAN','STRONG','A','SMALL','SUMMARY'].includes(node.tagName))
  const prior=nodes.map(node=>({node,children:[...node.childNodes],href:node.getAttribute('href')}))
  const restore=()=>prior.forEach(({node,children,href})=>{
    node.replaceChildren(...children)
    if(node.tagName==='A'){
      if(href===null)node.removeAttribute('href')
      else node.setAttribute('href',href)
    }
  })
  async function refresh(){
    if(disposed)return false
    active?.abort()
    const controller=active=new AbortController()
    let doc
    try{
      doc=await publishedContent({...options,origin:location.origin,signal:controller.signal})
    }catch{
      if(!controller.signal.aborted)restore()
      return false
    }
    if(controller.signal.aborted||disposed)return false
    restore()
    if(!doc)return false
    const {title,description,body,question,answer,cta,author}=doc.content
    const values={title,description,body,question,answer,cta,author}
    for(const node of nodes){
      const field=node.dataset.niwaField
      if(!Object.hasOwn(values,field) || !values[field])continue
      node.textContent=values[field]
      if(node.tagName==='A' && field==='cta')node.href=doc.target
    }
    return true
  }
  const resume=e=>{if(e.persisted)void refresh()}
  addEventListener('pageshow',resume)
  return {ready:refresh(),refresh,destroy(){
    if(disposed)return
    disposed=true
    active?.abort()
    removeEventListener('pageshow',resume)
    restore()
  }}
}
