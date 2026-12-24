import {endpoint,createNiwa} from './api.js'
import {detectApp,planApp,snippet} from './install-app.js'
import {planDiscovery,planVerification} from './install-discovery.js'
import {planMcp} from './install-mcp.js'

export async function planInstallation(options){
  const origin=new URL(endpoint(options)).origin
  if(options.service!==undefined && !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(options.service))
    throw Error('Invalid service ID')
  const flags=options.app==='auto'?{...options,app:detectApp()}:options
  const edits=[]
  if(flags.app!==undefined || flags.html!==undefined)edits.push(planApp(flags,origin))
  if(flags.mcp!==undefined)edits.push(planMcp(flags,origin))
  const verify=flags['verify-domain']!==undefined
  if(verify)edits.push(planVerification(flags))
  const discovery=flags.discovery!==undefined || (!verify && flags.site!==undefined)
  if(discovery)edits.push(await planDiscovery(flags))
  const plan={origin,app:flags.app,edits,mount:snippet(origin,flags)}
  if(flags.remove){
    if(!edits.length)throw Error('Specify the installation to remove')
    return plan
  }
  const {store,products}=await createNiwa(flags).catalog()
  if(store?.id!==flags.store || !Array.isArray(products))throw Error('Unexpected catalog response')
  if(verify && new URL(store.url).origin!==flags.site)throw Error('This store is registered to a different website')
  if(discovery && (store.marketplace!==true || new URL(store.url).origin!==new URL(flags.site).origin))
    throw Error('Check the store origin and marketplace opt-in')
  if(flags.service && !products.some(p=>p.id===flags.service && p.storeId===store.id && p.kind==='service' && p.source==='native'))
    throw Error('Choose a published native service belonging to this store')
  return {...plan,name:String(store.name).replace(/\p{C}/gu,''),count:products.length}
}
