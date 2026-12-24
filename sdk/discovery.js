import {endpoint} from './api.js'

export function discoveryURL(options,site) {
  const root=endpoint(options)
  const url=new URL(site)
  if (url.pathname!=='/' || url.search || url.hash || url.username || url.password)
    throw new Error('Use a site origin without paths, credentials or parameters')
  const local=host=>['127.0.0.1','localhost','[::1]'].includes(host)
  if (url.protocol!=='https:' && !(url.protocol==='http:' && local(url.hostname)))
    throw new Error('Site discovery requires HTTPS or a local development origin')
  if (!local(url.hostname) && local(new URL(root).hostname))
    throw new Error('A public storefront requires a hosted Niwa server')
  return root+'/discovery?'+new URLSearchParams({origin:url.origin})
}

export function discoveryLink(options) {
  let link
  return store=>{
    link?.remove()
    if (store?.id!==options.store || store.marketplace!==true) return
    let href
    try {
      if (new URL(store.url).origin!==location.origin) return
      href=discoveryURL(options,location.origin)
    } catch { return }
    if (document.head.querySelector('link[data-niwa-discovery]')) return
    link=document.createElement('link')
    link.rel='describedby'
    link.type='application/json'
    link.dataset.niwaDiscovery=store.id
    link.href=href
    document.head.append(link)
  }
}
