import {directBookings} from './direct-bookings.js'
import {endpoint} from './api.js'
import {clock} from './native-visitor-scope.js'
import {schedulerView} from './native-scheduler-view.js'
import {labels} from './native-scheduler-labels.js'

const pad=n=>String(n).padStart(2,'0')
const localMonth=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)
const validInstant=s=>typeof s==='string' && Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s

// The browser's local calendar defines the day. Keep the UTC instant for review and confirmation.
function byDate(values,month,locale) {
  const days=Object.create(null)
  const time=clock(locale)
  for(const start of [...new Set(values.filter(validInstant))].sort()){
    const date=new Date(start)
    if(date.getTime()<=Date.now() || localMonth(date)!==month)continue
    const day=month+'-'+pad(date.getDate())
    const info=days[day]??={available:true,slots:[]}
    const label=time(date)
    info.slots.push({date:day,start_at:start,time:label,label})
  }
  return days
}

async function post(root,path,body,signal) {
  const timeout=AbortSignal.timeout(30000)
  const response=await fetch(root+path,{
    method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
    signal:signal?AbortSignal.any([signal,timeout]):timeout,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  })
  if(!response.ok){
    const fault=await response.json().catch(()=>null)
    const status=response.status===502 && fault?.error!=='calendar_check_failed'?503:response.status
    throw Object.assign(new Error('Booking request failed'),{status})
  }
  return response.json()
}

export function mountScheduler({host,base,store,locale,options={},config={},data,native,workspace}) {
  const root=endpoint({base,store})
  if(new URL(root).origin!==location.origin)throw Error('Booking requires the website origin')
  const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone
  const agency=data.widget?.agency||{}
  const lang=String(locale||config.language||'en').toLowerCase().split('-')[0]
  const sr=lang==='sr'
  const i18n=Object.hasOwn(labels,lang)?labels[lang]:labels.en
  const local=sr?'sr-Latn':Object.hasOwn(labels,lang)?lang:'en'
  const direct=agency.bookingService && directBookings({base:options.workspaceBase||options.bookingBase,api:workspace?.api,visit:()=>workspace?.visit,store,productId:agency.bookingService,locale:local,lang,shop:!!workspace?.shop})
  const copy=sr?{
    confirm:'Potvrđujem termin i slanje podataka servisu Cal.com radi zakazivanja.',
    stale:'Kalendar je osvežen. Izaberite termin ponovo.',
    invalid:'Proverite ime, broj telefona i imejl.',
    busy:'Sačekajte minut pre novog pokušaja.',
    unavailable:'Kalendar trenutno nije dostupan. Zahtev nije poslat. Pokušajte ponovo.',
    unknown:'Ne možemo da proverimo da li je termin zakazan. Proverite imejl pre nego što pokušate ponovo.',
    other:'Otvori kalendar na Cal.com'
  }:{
    confirm:'I confirm this time and agree to share my details with Cal.com for this booking.',
    stale:'The calendar was refreshed. Please choose a time again.',
    invalid:'Check your name, phone number and email.',
    busy:'Wait a minute before trying again.',
    unavailable:'The calendar is unavailable. Nothing was submitted. Please try again.',
    unknown:'We could not verify the booking. Check your email before trying again.',
    other:'Open the calendar on Cal.com'
  }
  let proposal=workspace?.proposal
  const previous=native.Scheduler
  let active,disposed=false,submitting=false,uncertain=false
  const accepted=new Set()
  const View=schedulerView({
    scope:host,overlayTheme:options.calendarTheme,locale:local,i18n,
    services:[{id:agency.bookingService||store,name:direct?'':(agency.bookingLabel||i18n.schedulerTitle)+' · 15 min'}],
    contactFields:direct?['email']:undefined,
    customFields:[{type:'checkbox',id:'confirm',label:direct?direct.consent:copy.confirm,required:true}],
    closed(view){
      view.request?.abort()
      view.approval=null
      if(active===view)active=null
    }
  })

  function fallback(view,message) {
    const section=document.createElement('section')
    section.className='niwa-scheduler__step'
    const text=document.createElement('p')
    text.setAttribute('role','alert')
    text.className='niwa-scheduler__empty'
    text.textContent=message
    section.append(text)
    const url=!direct && URL.canParse(agency.bookingUrl)?new URL(agency.bookingUrl):null
    if(!uncertain && !submitting && url?.protocol==='https:' && !url.username && !url.password){
      const open=document.createElement('button')
      open.type='button'
      open.className='niwa-scheduler__primary'
      open.textContent=copy.other
      open.addEventListener('click',()=>{
        view.destroy()
        if(options.onBook)options.onBook()
        else window.open(url.href,'_blank','noopener,noreferrer')
      })
      section.append(open)
    }
    view._swapStep('notice',section)
    view.root.classList.remove('niwa-scheduler--initializing')
    view._setBusy(false,'')
  }

  View.prototype._loadMonth=async function(notice=''){
    if(direct?.pending)return direct.show(this,()=>checkBooking(this))
    if(uncertain||submitting)return fallback(this,uncertain?copy.unknown:i18n.booking)
    const proposed=proposal
    proposal=undefined
    if(proposed){
      this.month=new Date(proposed)
      this.month.setDate(1)
    }
    const month=localMonth(this.month)
    this.request?.abort()
    const req=this.request=new AbortController()
    this.approval=null
    this.selectedSlot=null
    this.selectedDate=''
    this._setBusy(true,i18n.loadingAvailability)
    try{
      const {slots,offer,name,members}=direct ? await direct.calendar(this.teamId) : await post(root,'/availability',{month,timeZone},req.signal)
      if(req.signal.aborted||this!==active)return
      if(direct){
        this.offer=offer
        this._service().name=name
        this.team=members??[]
        if(this.teamId&&!this.team.some(m=>m.id===this.teamId)){
          this.teamId=''
          return this._loadMonth(direct.copy.slotUnavailable)
        }
      }
      this.days=byDate(slots.filter(s=>!accepted.has(s)),month,local)
      this._setBusy(false,'')
      this._showDateStep()
      this.root.classList.remove('niwa-scheduler--initializing')
      if(proposed){
        const match=Object.values(this.days).flatMap(day=>day.slots).find(s=>s.start_at===proposed)
        if(match){
          this.selectedDate=match.date
          return this._review(match)
        }
        notice=direct.copy.slotUnavailable
      }
      if(notice){
        const info=document.createElement('p')
        info.className='niwa-scheduler__empty'
        info.setAttribute('role','alert')
        info.textContent=notice
        this.content.firstElementChild.prepend(info)
      }
    }catch{
      if(!req.signal.aborted&&this===active)fallback(this,i18n.schedulerUnavailable)
    }
  }

  View.prototype._selectDate=function(date){
    this.selectedDate=date
    this._markSelectedDay(date)
    this._showTimeStep(this.days[date].slots)
  }

  View.prototype._review=async function(selection){
    if(this!==active||this.content.inert||submitting||uncertain)return
    this.selectedSlot=selection
    this.request?.abort()
    const req=this.request=new AbortController()
    const slot=selection.start_at
    this._setBusy(true,i18n.loadingTimes)
    try{
      if(direct){
        const {slots,offer,notice,form}=await direct.calendar(this.teamId)
        if(req.signal.aborted||this!==active)return
        if(!slots.includes(slot) || offer.price!==this.offer.price || offer.currency!==this.offer.currency ||
          offer.title!==this.offer.title || offer.durationMinutes!==this.offer.durationMinutes)
          return this._loadMonth(direct.copy.slotUnavailable)
        this.approval={slot,offer,notice,expiresAt:new Date(Date.now()+300000).toISOString()}
        this.cfg.contactFields=[...(form?.askName?['name']:[]),...(form?.askPhone?['phone']:[]),'email']
        this.cfg.customFields=[...(form?.questions??[]),{type:'checkbox',id:'confirm',label:notice==='bookingMeet'?direct.copy.bookingMeet:direct.consent,required:true}]
        this.cfg.confirmationNote=form?.note
        if(form?.confirmWhatsApp)this.cfg.customFields.push({type:'checkbox',id:'whatsapp',label:direct.copy.confirmWhatsApp})
        if(notice==='bookingUpdates')this.cfg.customFields.push({type:'checkbox',id:'updates',label:direct.copy.bookingUpdates})
        this._setBusy(false,'')
        this._showContactStep()
        if(form?.confirmWhatsApp){
          const fields=this.content.querySelector('form').elements
          fields.phone.addEventListener('input',()=>{fields.booking_field_whatsapp.checked=false})
        }
        if(notice==='bookingMeet'){
          const fields=this.content.querySelector('form').elements
          fields.email.addEventListener('input',()=>{fields.booking_field_confirm.checked=false})
        }
        if(offer.price)this.content.querySelector('button[type=submit]').textContent=direct.copy.holdTime
        return
      }
      const review=await post(root,'/booking-review',{slot,timeZone},req.signal)
      if(req.signal.aborted||this!==active)return
      if(review.slot!==slot || review.timeZone!==timeZone || typeof review.token!=='string'||!review.token||
        !(Date.parse(review.expiresAt)>Date.now()))throw Error('Invalid slot review')
      this.approval=review
      this._setBusy(false,'')
      this._showContactStep()
      const phone=this.content.querySelector('input[type=tel]')
      if(phone && agency.phoneHint)phone.placeholder=agency.phoneHint
    }catch(error){
      if(req.signal.aborted||this!==active)return
      if(error.status===409)return this._loadMonth(copy.stale)
      fallback(this,i18n.schedulerUnavailable)
    }
  }

  function confirmed(view,slot,bookingId){
    accepted.add(slot)
    if(view!==active)return
    view.finished=true
    view._setBusy(false,'')
    view._showSuccessStep()
    view.resolve({appointment:{id:bookingId,slot}})
    setTimeout(()=>{
      if(view!==active)return
      view.destroy()
      if(options.booked)options.booked(slot)
      else if(!view.options.overlay)native.MorphController?.close()
    },view.cfg.confirmationNote?Math.max(5000,view.cfg.confirmationNote.length*55):1600)
  }

  async function checkBooking(view){
    if(view!==active||submitting||!direct.pending)return
    submitting=true
    view._setBusy(true,i18n.booking)
    let result
    try{
      result=await direct.submit()
    }catch(error){
      submitting=false
      if(view!==active)return
      if(direct.pending)return direct.show(view,()=>checkBooking(view),true)
      if(view.step==='contact' && [400,422,429].includes(error.status)){
        view._setBusy(false,'')
        throw Error(error.status===429?i18n.schedulerUnavailable:i18n.invalidEmail)
      }
      return view._loadMonth(error.code==='booking_consent'?direct.copy.bookingReview:direct.copy.slotUnavailable)
    }
    submitting=false
    if(result.status==='confirmed')return confirmed(view,result.slot,result.bookingId)
    if(view!==active)return
    if(result.status==='pending_payment')return direct.show(view,()=>checkBooking(view))
    return view._loadMonth(result.status==='expired'?direct.copy.holdExpired:direct.copy.bookingCancelled)
  }

  View.prototype._book=async function({name,email,phone,custom_fields}){
    if(this!==active || submitting || uncertain || !custom_fields.confirm)return
    const approval=this.approval
    if(!approval || approval.slot!==this.selectedSlot.start_at || Date.parse(approval.expiresAt)<=Date.now())
      return this._loadMonth(direct?direct.copy.slotUnavailable:copy.stale)
    if(direct){
      direct.begin(this,email,custom_fields,name,phone)
      return checkBooking(this)
    }
    this.approval=null
    const slot=approval.slot
    this._setBusy(true,i18n.booking)
    submitting=true
    try{
      const result=await post(root,'/book',{slot,timeZone,token:approval.token,name,email,phone,confirm:true})
      if(result.status!=='confirmed'||result.slot!==slot||!result.bookingId)throw Error('Booking not confirmed')
      confirmed(this,slot,result.bookingId)
    }catch(error){
      if([422,429,502].includes(error.status)){
        if(this!==active)return
        this.approval=approval
        this._setBusy(false,'')
        throw Error(error.status===422?copy.invalid:error.status===502?copy.unavailable:copy.busy)
      }
      if(error.status===409||error.status===400){
        submitting=false
        if(this===active)return this._loadMonth(copy.stale)
        return
      }
      uncertain=true
      if(this===active)fallback(this,copy.unknown)
    }finally{ submitting=false }
  }

  function open(overlay=false,teamMemberId){
    if(disposed||submitting)return Promise.resolve({cancelled:true})
    active?.destroy()
    if(native.Scheduler!==scheduler){
      native.Scheduler?.destroy?.()
      native.Scheduler=scheduler
    }
    active=new View({overlay,teamMemberId,title:agency.bookingLabel||i18n.schedulerTitle})
    const opened=active.start()
    if(active.root){
      workspace?.action()
      options.onBookingOpen?.()
    }
    return opened
  }
  function destroy(){active?.destroy()}
  const scheduler={activate:options=>open(false,options?.teamMemberId),openOverlay:()=>open(true),destroy}
  native.Scheduler=scheduler
  function cleanup(){
    disposed=true
    direct?.reset()
    destroy()
    if(native.Scheduler===scheduler)native.Scheduler=previous
  }
  cleanup.open=scheduler.activate
  cleanup.openOverlay=scheduler.openOverlay
  cleanup.pending=()=>!!direct?.pending
  return cleanup
}
