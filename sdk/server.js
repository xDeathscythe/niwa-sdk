// Server-only entry point. Browser modules never receive or import a site secret.
export function serverConnection({base,store,token}){
  if(typeof window!=='undefined'||typeof process==='undefined'||!process.versions?.node)throw Error('Use the Niwa server client from Node.js only.')
  const url=URL.parse(base)
  const local=['localhost','127.0.0.1','[::1]'].includes(url?.hostname)
  if(!url || url.origin!==base || (url.protocol!=='https:'&&!(local&&url.protocol==='http:')) ||
    !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(store) || !/^niwa_site_[A-Za-z0-9_-]{43}$/.test(token))throw Error('Invalid Niwa server settings.')
  async function call(scope,data){
    const path=base+'/api/servers/'+store+'/'+scope
    try{
      const res=await fetch(path,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000),
        headers:{Authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(data)})
      if(res.ok && !res.redirected && res.url===path && res.headers.get('content-type')?.split(';')[0]==='application/json'){
        const result=await res.json()
        if(scope==='catalog'?result.storeId===store&&Array.isArray(result.offers):typeof result.reply==='string')return result
      }
    }catch{}
    throw Error('Niwa could not complete this server request.')
  }
  return {
    catalog:()=>call('catalog',{}),
    chat:({message,session,productId})=>call('chat',{message,session,productId})
  }
}
