import {watchVisibility} from './page-visibility.js'
import {createNiwa} from './api.js'
import {captureCheck,conversionCheck,installing,reportCheck} from './check.js'
import {discoveryLink,discoveryURL} from './discovery.js'
import {mountSiteContent} from './site-content.js'
import {dropVisit,takeVisit} from './visitor-actions.js'
import {trafficSession,watchRoutes,engagement} from './page-traffic.js'

// The host supplies the trusted workspace origin. The public agency response cannot redirect chat.
// `shop` is a site that installed the chat for its whole catalog. Without it the page offers one appointment service.
// `end` removes a chat the store has switched off since the page loaded.
export function workspaceVisitor(options,signal,host,hide,end) {
  const {store,workspaceBase:base,bookingBase,shop}=options
  if(!base)return
  if(!shop && (new URL(base).origin!==base || bookingBase!==undefined && bookingBase!==base))
    throw new TypeError('Use one Niwa workspace origin')
  const target={base,store}
  if(!shop)discoveryURL(target,location.origin)
  captureCheck()
  const checking=installing(store)
  const nonce=conversionCheck(store)
  const permitted=!checking && navigator.doNotTrack!=='1' && !navigator.globalPrivacyControl
  const analyticsConsent=permitted && options.analyticsConsent===true
  const visitKey=new URL(base).origin+'/'+store
  if(!checking && options.sessionStorage===false)dropVisit(visitKey)
  const resumed=!checking && options.sessionStorage!==false?takeVisit(visitKey):undefined
  // After consent is withdrawn nothing may join new messages to the measured session. The visitor still sees the conversation.
  const prior=resumed?.measured && !analyticsConsent?undefined:resumed?.session
  const session=checking?undefined:trafficSession(visitKey,analyticsConsent && options.sessionStorage!==false,prior)
  const api=createNiwa({...target,preview:!!nonce,analyticsConsent:analyticsConsent||undefined,measurement:options.measurement,session},
    ()=>host.isConnected && !host.hidden)
  const discovery=discoveryLink(target),content=mountSiteContent(target)
  signal.addEventListener('abort',()=>{discovery();content.destroy();void api.withdrawMeasurement().catch(()=>{})},{once:true})
  const pages=new Set()
  let workspace,visit,proposal,sharedTopics=false,changed,hideTools=false,checkedService,quiet=()=>true
  const query=new URLSearchParams(location.search)
  let given=options.product,landing=query.get('niwa_offer') || given || query.get('product')
  const experiments=()=>shop && analyticsConsent && workspace.widget?.experimentPaths?.length>0
  async function connect(site){
    workspace=await api.catalog()
    if(signal.aborted)return
    if(!shop && (workspace.store?.id!==store || new URL(workspace.store.url).origin!==location.origin))
      throw Error('The store has not registered this site')
    const prefs=workspace.widget||{}
    if(nonce){
      if(workspace.store.id!==store || new URL(workspace.store.url).origin!==location.origin)throw Error('Invalid preview site')
      const saved=await api.preview(nonce)
      Object.assign(prefs,saved,{voice:null,recovery:null,leadForm:null,handoff:false})
      if(signal.aborted)return
    }
    const topicNames=site?.widget?.agency?.topics
    sharedTopics=Array.isArray(topicNames) && topicNames.length>0 && topicNames.length===prefs.topicLabels?.length &&
      topicNames.every((label,i)=>label===prefs.topicLabels[i])
    if(!site && !shop){
      const bookingService=options.serviceId
      if(!workspace.products.some(row=>row.id===bookingService && row.storeId===store && row.kind==='service' && row.source==='native'))
        throw Error('Choose a published Niwa service')
      site={store:workspace.store,products:[],widget:{agency:{bookingService,topics:[]}}}
    }
    site??={store:workspace.store,products:workspace.products,widget:{...prefs,agency:prefs.agency??{topics:[]}}}
    const widget={...site.widget}
    // Corner widths belong to a different control. Let center mode use its own defaults.
    if(prefs.center===true && !widget.center)delete widget.sizes
    for(const key of ['on','theme','label','greet','placeholder','avatar','labelColor','placeholderColor','lang',
      'cornerDesktop','cornerTablet','cornerPhone','sizes','full','handoff','launch','center','arrowColor']){
      if(widget[key]!=null && prefs.inheritedAppearance?.includes(key))continue
      if(prefs[key]!=null && prefs[key]!=='')widget[key]=prefs[key]
    }
    // Until the owner picks a theme, the glass follows the page: light on light sites, dark on dark ones.
    if(shop && (!widget.theme || prefs.inheritedAppearance?.includes('theme')))widget.theme=pageTone()
    if(site.widget.on===false)widget.on=false
    const avatar=widget.avatar && URL.canParse(widget.avatar,base) ? new URL(widget.avatar,base) : null
    widget.avatar=avatar && [new URL(base).origin,location.origin].includes(avatar.origin) && !avatar.username && !avatar.password &&
      avatar.pathname!=='/app/assets/img/niwa-admin-personal-assistant.png' ? avatar.href : ''
    if(prefs.visibility && widget.on!==false){
      await watchVisibility(host,prefs.visibility,signal,scope=>{
        hideTools=!!scope
        if(host.hidden)hide()
        changed?.()
      })
      if(signal.aborted)return
    }
    // A page test may send this visitor to its other version before anything is drawn.
    if(experiments() && widget.on!==false && await api.enterPage(workspace,()=>!signal.aborted && quiet()))return
    const id=site.widget.agency?.bookingService
    if(checking && prefs.serviceCheck && id && workspace.products.some(p=>
      p.id===id && p.storeId===store && p.kind==='service' && p.source==='native' && p.stock>0))checkedService=id
    const slot=query.get('slot'),offered=Date.parse(slot)>Date.now() && new Date(slot).toISOString()===slot
    if(shop){if(offered)proposal=slot}
    else if(!host.hidden && id && query.get('niwa_offer')===id && !checking && widget.on!==false &&
      workspace.store.marketplace===true && workspace.products.some(row=>row.id===id && row.kind==='service')){
      if(permitted && options.referralConsent===true && /^[\w-]{43}$/.test(query.get('niwa_ref')||''))refer(id)
      if(offered)proposal=slot
    }
    return {...site,widget}
  }
  // The Hub did not answer. Keep the launcher with its defaults.
  function offline(){
    workspace={store:{id:store,url:location.origin,currency:'EUR'},products:[],widget:{},delivery:{pickup:false,zones:[]}}
    return {...workspace,widget:{theme:pageTone(),agency:{topics:[]}}}
  }
  function refer(productId){
    visit=api.visit({ref:query.get('niwa_ref'),productId,consent:true}).then(r=>r.visitId)
    if(!shop)visit=visit.catch(()=>undefined)
    return visit
  }

  // A single-page site shows another product without loading a page.
  function show(id){
    given=landing=id
    proposal=undefined
    if(id && analyticsConsent && workspace?.products.some(p=>p.id===id))api.track('product_view',id)
  }

  function mount(openBooking){
    const panel=host.querySelector('.niwa-morph, .niwa-center, .niwa-shortcode')||host
    if(checking){
      const timer=setTimeout(()=>reportCheck(target,workspace.store,host,panel,panel,workspace.widget?.on!==false,checkedService),180)
      signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
      return
    }
    document.addEventListener('click',event=>{
      const button=event.target.closest?.('[data-niwa-booking]')
      if(host.hidden || button?.dataset.niwaBooking!==store || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return
      event.preventDefault()
      openBooking()
    },{signal})
    discovery(workspace.store)
    let path=location.pathname
    const restart=engagement(analyticsConsent && api.track,signal)
    const viewed=()=>{
      if(signal.aborted || !analyticsConsent || host.hidden)return
      api.track('page_view')
      restart()
    }
    changed=()=>{
      const moved=path!==location.pathname
      if(!moved && !workspace.widget?.visibility)return
      path=location.pathname
      for(const notify of pages)notify()
      if(!moved)return
      if(experiments()){
        const target=path
        const current=()=>!signal.aborted && target===location.pathname
        void api.enterPage(workspace,()=>current() && quiet()).then(sent=>{if(!sent && current())viewed()})
      }else viewed()
    }
    if(!workspace.widget?.visibility && (analyticsConsent || pages.size)){
      watchRoutes(changed,signal)
    }
    if(!analyticsConsent)return
    const first=path
    void content.test(api.slotTests).then(()=>{
      if(signal.aborted || first!==path)return
      viewed()
      if(given && landing===given && workspace.products.some(p=>p.id===landing))api.track('product_view',landing)
    })
    window.addEventListener('niwa:morph:open',event=>{
      if(event.detail?.id===panel.id)api.track('chat_open')
    },{signal})
  }

  return {api,connect,offline,mount,show,checking,resumed,refer,shop:!!shop,visitKey,analyticsConsent,preview:!!nonce,
    get landing(){return landing},
    referral:shop && !checking && query.get('niwa_ref') && options.consent!==false?options.consent===true?'given':'ask':'',
    whenQuiet(test){quiet=()=>host.isConnected && !host.hidden && !hideTools && !checking && !api.savedCartActive && test()},
    toolsVisible:()=>!signal.aborted && (!checking || !!nonce) && !hideTools && !host.hidden && host.isConnected,
    onPageChange(fn){pages.add(fn);return ()=>pages.delete(fn)},
    get presentation(){
      const {attention,leave,leadForm}=workspace.widget||{}
      return {attention,leave,leadForm}
    },
    get catalog(){return {store:workspace.store,products:workspace.products,commerce:workspace.commerce,delivery:workspace.delivery}},
    async refresh(){
      if(nonce)return workspace
      const next=await api.catalog()
      if(next.widget?.on===false)end()
      if(!signal.aborted){
        workspace=next
        // The owner may have left or joined the directory since the page loaded.
        if(!checking)discovery(next.store)
      }
      return next
    },
    get widget(){return workspace.widget||{}},
    get sharedTopics(){return sharedTopics},
    get visit(){return visit},
    get proposal(){return proposal},
    action:()=>api.track('action_button_clicked')
  }
}

// The first solid background behind the page decides. A page that paints none is white.
function pageTone(){
  for(const node of [document.body,document.documentElement]){
    const [r,g,b,a=1]=(getComputedStyle(node).backgroundColor.match(/[\d.]+/g)||[]).map(Number)
    if(a>.5)return (r*.299+g*.587+b*.114)<110?'dark':'light'
  }
  return 'light'
}
