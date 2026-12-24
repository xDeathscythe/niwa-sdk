// Express-compatible, same-origin SDK endpoint for service businesses. Mount after JSON parsing.
export function agencyHandler({store,origin,profile,match,copy,widget={},services=[],bookingTopics=[],appointments,bookingService,limit=24}){
  const site=new URL(origin)
  const validId=value=>typeof value==='string' && /^[a-z0-9][a-z0-9_-]{0,62}$/.test(value)
  if(!validId(store)||site.origin!==origin||
    !(site.protocol==='https:'||site.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(site.hostname)))throw Error('Invalid Niwa agency site')
  let booking
  if(bookingService!==undefined){
    if(!validId(bookingService)||profile.bookingUrl!==undefined||appointments!==undefined)throw Error('Invalid Niwa booking service configuration')
    booking={bookingService}
  }else{
    const url=new URL(profile.bookingUrl)
    if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid booking URL')
    booking={bookingUrl:url.href}
  }
  const topics=profile.topics.map(({label,answer,url})=>{
    const page=new URL(url,origin)
    if(!label||!answer||page.origin!==origin||page.username||page.password||page.search||page.hash)throw Error('Invalid public agency topic')
    return {label,answer,path:page.pathname}
  })
  const cards=services.map(({id,title,description,priceLabel,image,url})=>{
    const picture=new URL(image,origin),page=new URL(url,origin)
    if(![picture,page].every(link=>link.origin===origin&&!link.username&&!link.password&&!link.search&&!link.hash))
      throw Error('Invalid agency service URL')
    return {id,title,description,priceLabel,image:picture.pathname,url:page.pathname}
  })
  const catalog={
    store:{id:store,url:origin,name:profile.name,policy:'',currency:'EUR',marketplace:false},products:cards,
    widget:{...widget,on:true,catalog:true,handoff:false,greet:profile.greeting,agency:{
      topics:topics.map(t=>t.label),bookingLabel:profile.bookingLabel,...booking,
      bookingNote:copy.bookingNote,phoneHint:copy.phoneHint,more:copy.more,details:copy.details,privacy:copy.privacy
    }}
  }
  // Limit public inference per process. Neither prompts nor IP addresses go into persistent storage.
  let reset=0,total=0,running=0
  const visitors=new Map()
  return async function handler(req,res){
    res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'})
    if(req.method==='GET' && req.path==='/')return res.json(catalog)
    if(appointments && ['/availability','/booking-review','/book'].includes(req.path))return appointments(req,res)
    if(req.method!=='POST'||req.path!=='/chat')return res.status(404).json({error:'Unavailable'})
    if(req.get('origin')!==origin || !req.is('application/json'))return res.status(403).json({error:'Forbidden'})
    const {message,session,topic}=req.body||{}
    if(typeof session!=='string'||!/^[0-9a-f-]{36}$/i.test(session) ||
      Object.keys(req.body).some(k=>!['message','session','topic'].includes(k)))return res.status(400).json({error:'Invalid request'})
    const answer=index=>{
      const row=topics[index]
      const products=cards.filter((_,i)=>services[i].topics.includes(index))
      return res.json(row?{reply:row.answer,products,page:row.path,booking:bookingTopics.includes(index)}:{reply:copy.fallback,products:[]})
    }
    if(topic!==undefined){
      if(!Number.isInteger(topic)||!topics[topic]||message!==undefined)return res.status(400).json({error:'Invalid topic'})
      return answer(topic)
    }
    if(typeof message!=='string'||!message.trim()||message.length>600||message.includes('\0'))return res.status(400).json({error:copy.invalid})
    if(/@|(?:\p{Nd}[\s\p{Cf}()+.-]*){9}/u.test(message.normalize('NFKC')))return res.json({reply:copy.private,products:[],private:true})
    const now=Date.now()
    if(now>=reset){visitors.clear();total=0;reset=now+60000}
    const key=req.ip
    if(total>=160||running>=4||(visitors.get(key)||0)>=limit)return res.status(429).json({error:copy.busy})
    visitors.set(key,(visitors.get(key)||0)+1)
    total++
    running++
    try{
      const selected=await match(message.trim(),topics)
      return answer(Number.isInteger(selected)?selected:-1)
    }catch{
      return res.json({reply:copy.unavailable,products:[]})
    }finally{running--}
  }
}
