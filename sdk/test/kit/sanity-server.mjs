// A stand-in for the Sanity API: queries, mutations and drafts on the seed content. For live.mjs only.
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {everything,store} from './everything.mjs'

export const token='test-token'
export async function sanityServer(site){
  const {evaluate,parse}=await import(pathToFileURL(createRequire(join(site,'package.json')).resolve('groq-js')))
  const here=process.cwd()
  process.chdir(site)
  const docs=structuredClone((await import(pathToFileURL(join(site,'sanity/demo.ts')))).readSeed())
  process.chdir(here)
  const log=[]
  // The real API gives images an address on its own CDN.
  for(const doc of docs)if(doc._type==='sanity.imageAsset'){
    const {width,height}=doc.metadata.dimensions,id='image-'+Buffer.from(doc._id).toString('hex').padEnd(40,'0').slice(0,40)+'-'+width+'x'+height+'-png'
    const old=doc._id
    doc._id=id
    doc.url='https://cdn.sanity.io/images/testproj/production/'+id.slice(6).replace(/-png$/,'.png')
    const swap=value=>{if(value && typeof value==='object')for(const [k,v] of Object.entries(value)){if(k==='_ref'&&v===old)value[k]=id;else swap(v)}}
    docs.forEach(swap)
  }
  docs.push(...everything(docs.filter(doc=>doc._type==='sanity.imageAsset').map(doc=>doc._id)).map(doc=>({_createdAt:'2026-12-24T09:00:00Z',_updatedAt:'2026-12-24T09:00:00Z',_rev:'1',...doc})))
  const view=perspective=>{
    const isDraft=d=>d._id.startsWith('drafts.')
    if(perspective==='raw')return docs
    if(perspective!=='drafts')return docs.filter(d=>!isDraft(d))
    const drafts=new Map(docs.filter(isDraft).map(d=>[d._id.slice(7),{...d,_originalId:d._id,_id:d._id.slice(7)}]))
    return [...docs.filter(d=>!isDraft(d)&&!drafts.has(d._id)),...drafts.values()]
  }
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost')
    let body=''
    req.setEncoding('utf8')
    for await(const part of req)body+=part
    const send=(status,value)=>res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(value))
    const member=req.headers.authorization==='Bearer '+token
    try{
      if(url.pathname==='/api/stores/demo')return send(200,store)
      if(url.pathname.includes('/data/query/')){
        const posted=body?JSON.parse(body):null
        const query=posted?.query??url.searchParams.get('query')
        const params=posted?.params??Object.fromEntries([...url.searchParams].filter(([k])=>k.startsWith('$')).map(([k,v])=>[k.slice(1),JSON.parse(v)]))
        const perspective=url.searchParams.get('perspective')??'raw'
        if(perspective!=='published' && !member)return send(401,{error:'Unauthorized'})
        log.push({query,params,perspective,method:req.method})
        // Documents with a dot in their ID are private.
        const dataset=view(perspective).filter(d=>member||!d._id.includes('.'))
        return send(200,{ms:1,query,result:await (await evaluate(parse(query,{params}),{dataset,params})).get()})
      }
      if(url.pathname.includes('/data/mutate/')){
        if(!member)return send(401,{error:'Unauthorized'})
        const created=JSON.parse(body).mutations.map(m=>m.create)
        docs.push(...created)
        return send(200,{transactionId:'t',results:created.map(d=>({id:d._id,operation:'create',document:d}))})
      }
      send(404,{error:url.pathname})
    }catch(error){send(400,{error:error.message})}
  })
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  return {docs,log,host:'http://127.0.0.1:'+server.address().port,close:()=>server.close()}
}
