// Node 24. Browser details go directly to the configured provider on final confirmation only.
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'

const minute=60000
const day=1440*minute
const digest=value=>createHash('sha256').update(value).digest('hex')
const iso=t=>new Date(t).toISOString()
const validTime=value=>typeof value==='string' && Number.isFinite(Date.parse(value)) && iso(value)===value
const exact=(body,keys)=>body && typeof body==='object' && !Array.isArray(body) &&
  Object.keys(body).length===keys.length && keys.every(k=>Object.hasOwn(body,k))
const slotKeys=['slot','timeZone']
const formKeys=[...slotKeys,'token','name','email','phone','confirm']
const fields=value=>typeof value==='string' && !/[\p{Cc}\p{Bidi_Control}]/u.test(value)

function contact(body,regionPhoneCode){
  if(!fields(body.name)||!fields(body.email)||!fields(body.phone))return
  const name=body.name.trim().replace(/\s+/gu,' ')
  const email=body.email.trim().toLowerCase()
  let phone=body.phone.trim().replace(/[ ().-]/g,'')
  if(phone.startsWith('00'))phone='+'+phone.slice(2)
  else if(phone.startsWith('0') && regionPhoneCode)phone='+'+regionPhoneCode+phone.slice(1)
  if(name.length<2 || name.length>100 || !/\p{L}/u.test(name)||/[<>@]/.test(name) ||
     email.length>191 || !/^[^@\s<>,;]{1,64}@[^@\s<>,;]+\.[^@\s<>,;]{2,}$/u.test(email) ||
     !/^\+?[1-9]\d{6,14}$/.test(phone))return
  return {name,email,phone:phone.startsWith('+')?phone:'+'+phone}
}

function monthOf(value,zone){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,month:'2-digit',year:'numeric'}).formatToParts(value)
  return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value
}
const send=(res,status,error)=>res.status(status).json({error})
const stale=res=>send(res,409,'slot_unavailable')
const uncertain=res=>send(res,503,'confirmation_unknown')

export function appointmentHandler({origin,eventTypeId,phoneField,bookingUrl,file,regionPhoneCode}){
  if(!Number.isSafeInteger(eventTypeId)||eventTypeId<=0||!phoneField||!file||new URL(bookingUrl).origin!=='https://cal.com')throw Error('Invalid Cal.com event')
  const scope=digest(JSON.stringify([origin,eventTypeId]))
  let db
  function ledger(){
    if(db)return db
    const opened=new DatabaseSync(file)
    opened.exec(`PRAGMA busy_timeout=4000;
      CREATE TABLE IF NOT EXISTS niwa_requests(
        token TEXT PRIMARY KEY,scope TEXT NOT NULL,slot TEXT NOT NULL,zone TEXT NOT NULL,expires INTEGER NOT NULL,
        state TEXT NOT NULL,proof TEXT,receipt TEXT
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS niwa_slot_claim ON niwa_requests(scope,slot) WHERE state IN ('sending','uncertain','confirmed');
      CREATE INDEX IF NOT EXISTS niwa_expiry ON niwa_requests(expires);`)
    db=opened
    return db
  }
  const cache=new Map()
  async function fetchTimes(start,end,zone){
    const url=new URL('https://api.cal.com/v2/slots')
    url.search=new URLSearchParams({eventTypeId:String(eventTypeId),start,end,timeZone:zone})
    const response=await fetch(url,{headers:{'cal-api-version':'2024-09-04'},redirect:'error',signal:AbortSignal.timeout(8500)})
    if(!response.ok)throw Error('Calendar unavailable')
    const result=await response.json()
    if(result.status!=='success'||!result.data||typeof result.data!=='object')throw Error('Invalid calendar response')
    const times=Object.values(result.data).flat().map(v=>Date.parse(v?.start)).filter(t=>t>Date.now())
    return [...new Set(times.map(iso))].sort()
  }
  async function available(slot,zone){
    const date=Date.parse(slot)
    if(date<=Date.now()||date>Date.now()+366*day)return false
    const times=await fetchTimes(iso(date-day).slice(0,10),iso(date+day).slice(0,10),zone)
    if(times.includes(slot))return true
    cache.clear()
    return false
  }
  async function dates(month,zone){
    const key=month+' '+zone
    const found=cache.get(key)
    if(found && found.until>Date.now())return found.items.filter(t=>Date.parse(t)>Date.now())
    const first=Date.parse(month+'-01T00:00:00Z')
    const next=new Date(first)
    next.setUTCMonth(next.getUTCMonth()+1)
    if(first>Date.now()+366*day||+next<Date.now()-day)return []
    const times=await fetchTimes(iso(first-day).slice(0,10),iso(+next+day).slice(0,10),zone)
    const items=times.filter(t=>monthOf(Date.parse(t),zone)===month)
    if(cache.size>=48)cache.delete(cache.keys().next().value)
    cache.set(key,{items,until:Date.now()+30000})
    return items
  }

  async function review({slot,timeZone},res){
    if(!await available(slot,timeZone))return stale(res)
    const db=ledger()
    const token=randomBytes(32).toString('base64url')
    const until=Date.now()+5*minute
    db.prepare("DELETE FROM niwa_requests WHERE expires<? AND (state IN ('ready','refused') OR slot<?)").run(Date.now(),iso(Date.now()-day))
    if(db.prepare("SELECT 1 FROM niwa_requests WHERE scope=? AND slot=? AND state IN ('sending','uncertain','confirmed')").get(scope,slot))return stale(res)
    db.prepare("INSERT INTO niwa_requests(token,scope,slot,zone,expires,state) VALUES(?,?,?,?,?,'ready')")
      .run(digest(token),scope,slot,timeZone,until)
    return res.json({slot,timeZone,token,expiresAt:iso(until),url:bookingUrl})
  }

  async function book(body,res){
    const {slot,timeZone,token}=body
    if(body.confirm!==true || typeof token!=='string'||!/^[a-zA-Z0-9_-]{43}$/.test(token))return send(res,422,'confirmation_required')
    const attendee=contact(body,regionPhoneCode)
    if(!attendee)return send(res,422,'invalid_contact')
    const db=ledger()
    const key=digest(token)
    const proof=digest(JSON.stringify([token,attendee]))
    const prior=db.prepare('SELECT * FROM niwa_requests WHERE token=? AND scope=? AND slot=? AND zone=?').get(key,scope,slot,timeZone)
    if(!prior || prior.proof && prior.proof!==proof)return stale(res)
    const confirmed=bookingId=>res.json({status:'confirmed',slot,bookingId})
    if(prior.state==='confirmed')return confirmed(prior.receipt)
    if(['sending','uncertain'].includes(prior.state))return uncertain(res)
    if(prior.state!=='ready'||prior.expires<Date.now())return stale(res)
    try{
      if(!await available(slot,timeZone))return stale(res)
    }catch{return send(res,502,'calendar_check_failed')}
    // One durable claim per event and time. An interrupted request never blindly repeats the provider POST.
    const claimed=db.prepare("UPDATE OR IGNORE niwa_requests SET state='sending',proof=? WHERE token=? AND state='ready' AND expires>?")
      .run(proof,key,Date.now())
    if(!claimed.changes){
      const latest=db.prepare('SELECT state,proof,receipt FROM niwa_requests WHERE token=?').get(key)
      if(!latest || latest.proof!==proof)return stale(res)
      return latest.state==='confirmed'?confirmed(latest.receipt):uncertain(res)
    }
    cache.clear()
    let state='uncertain',receipt=null
    try{
      const result=await fetch('https://api.cal.com/v2/bookings',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{'cal-api-version':'2026-02-25','Content-Type':'application/json'},
        body:JSON.stringify({eventTypeId,start:slot,attendee:{name:attendee.name,email:attendee.email,timeZone},
          bookingFieldsResponses:{[phoneField]:attendee.phone}})})
      if(result.status===400 || result.status===409 || result.status===422)state='refused'
      else if(result.ok){
        const {status,data}=await result.json()
        if(status==='success' && data?.status==='accepted' && typeof data.uid==='string' && data.uid &&
          Date.parse(data.start)===Date.parse(slot) && (!data.eventTypeId || data.eventTypeId===eventTypeId)){
          state='confirmed'
          receipt=randomUUID()
        }
      }
    }catch{ /* Never log provider payloads, attendee fields or the one-time token. */ }
    db.prepare("UPDATE niwa_requests SET state=?,receipt=? WHERE token=? AND state='sending'").run(state,receipt,key)
    cache.clear()
    if(state==='confirmed')return confirmed(receipt)
    if(state==='refused')return stale(res)
    return uncertain(res)
  }

  const visitors=new Map()
  let reset=0,requests=0,concurrent=0
  return async (req,res)=>{
    res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'})
    if(req.method!=='POST'||!['/availability','/booking-review','/book'].includes(req.path))return send(res,404,'unavailable')
    if(req.get('origin')!==origin||!req.is('application/json'))return send(res,403,'forbidden')
    const body=req.body
    if(!exact(body,req.path==='/availability'?['month','timeZone']:req.path==='/book'?formKeys:slotKeys))return send(res,422,'invalid_request')
    const {slot,month,timeZone}=body
    if(!fields(timeZone) || timeZone.length>64 || !timeZone ||
      (req.path==='/availability'?typeof month!=='string'||!/^20\d\d-(?:0[1-9]|1[012])$/.test(month):!validTime(slot)))return send(res,422,'invalid_date')
    try{monthOf(Date.now(),timeZone)}catch{return send(res,422,'invalid_timezone')}
    if(Date.now()>=reset){visitors.clear();requests=0;reset=Date.now()+minute}
    const key=req.ip
    const hits=visitors.get(key)||0
    if(hits>=45||requests>=240||concurrent>=12)return send(res,429,'busy')
    visitors.set(key,hits+1)
    requests++
    concurrent++
    try{
      if(req.path==='/availability'){
        const slots=await dates(month,timeZone)
        if(!slots.length)return res.json({slots})
        const taken=new Set(ledger().prepare(`SELECT slot FROM niwa_requests WHERE scope=? AND slot BETWEEN ? AND ?
          AND state IN ('sending','uncertain','confirmed')`).all(scope,slots[0],slots.at(-1)).map(r=>r.slot))
        return res.json({slots:slots.filter(value=>!taken.has(value))})
      }
      if(req.path==='/booking-review')return await review(body,res)
      return await book(body,res)
    }catch{return send(res,503,'unavailable')}
    finally{concurrent--}
  }
}
