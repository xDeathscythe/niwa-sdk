import {planFile} from './install-files.js'
import {discoveryURL} from './discovery.js'

export async function planDiscovery(flags) {
  if (!flags.discovery || !flags.site) throw Error('Use --discovery PUBLIC_DIR --site STOREFRONT_ORIGIN together')
  const profile=discoveryURL(flags,flags.site)
  const content=JSON.stringify({profile},null,2)+'\n'
  const file=flags.discovery+'/.well-known/niwa.json'
  const edit=planFile(file,original=>{
    if(original!==null && original!==content)throw Error('Existing discovery file preserved. Check '+file+' before changing it.')
    if(flags.remove && original===null)throw Error('No matching merchant discovery file')
    return flags.remove?null:content
  })
  if (!flags.remove) {
    const response=await fetch(profile,{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)})
    if (!response.ok) throw Error('Check the registered storefront origin, marketplace opt-in and available offers')
    const {merchant,marketplace,search}=await response.json()
    if (merchant?.id!==flags.store || merchant.origin!==new URL(flags.site).origin ||
        marketplace!==new URL(profile).origin+'/mcp' || search?.name!=='search_products' || search.arguments?.storeId!==flags.store)
      throw Error('Unexpected merchant discovery profile')
  }
  return {...edit,profile}
}
