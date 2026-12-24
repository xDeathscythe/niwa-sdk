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

// Only a file supplied by the owner can start verification. The installer never opts a merchant in.
export function planVerification(flags){
  const dir=flags['verify-domain'],site=URL.parse(flags.site)
  if(!dir || site?.protocol!=='https:' || site.origin!==flags.site || flags.discovery!==undefined)
    throw Error('Use --verify-domain PUBLIC_DIR --site HTTPS_ORIGIN before installing discovery')
  const name='niwa-verification.json'
  const {original}=planFile(name,text=>text)
  if(!original || original.length>4096)throw Error('Save the file downloaded from Catalog as '+name+' in the project root')
  const data=JSON.parse(original)
  if(data?.store!==flags.store || data.origin!==flags.site || typeof data.niwa!=='string' ||
    !/^[\w-]{43}$/.test(data.niwa) || Object.keys(data).length!==3)
    throw Error('Use the verification file for this store and site')
  const content=JSON.stringify({niwa:data.niwa,store:data.store,origin:data.origin},null,2)+'\n'
  const edit=planFile(dir+'/.well-known/'+name,current=>{
    if(current!==null && current!==content)throw Error('Existing domain verification file preserved')
    if(flags.remove && current===null)throw Error('No matching verification file')
    return flags.remove?null:content
  })
  if(edit.original===null)edit.mode=0o644
  return edit
}
