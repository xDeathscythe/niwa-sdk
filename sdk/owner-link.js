import {endpoint} from './api.js'

const valid=value=>typeof value==='string' && /^[A-Za-z0-9_-]{43}$/.test(value)

// The host authenticates its owner and selects all three values on the server.
export async function ownerLink({base,store,token}) {
  if(typeof window!=='undefined'||typeof document!=='undefined'||typeof WorkerGlobalScope!=='undefined')
    throw Error('Owner links require a server')
  if(typeof base!=='string'||URL.parse(base)?.origin!==base||!valid(token))
    throw TypeError('Invalid owner link configuration')
  const url=new URL('/api/owner-link',endpoint({base,store})).href
  try{
    const response=await fetch(url,{
      method:'POST',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({store})
    })
    if(response.status===200 && !response.redirected && response.url===url &&
      response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='application/json'){
      const data=await response.json()
      if(data?.store===store && data.expiresIn===60 && valid(data.ticket) && data.ticket!==token && Object.keys(data).length===3)
        return base+'/dashboard/'+store+'#'+data.ticket
    }
  }catch{
    // Transport and JSON errors may include credentials or response fragments.
  }
  throw Error('Could not create an owner link')
}
