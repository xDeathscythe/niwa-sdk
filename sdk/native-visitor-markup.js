import {centerRules,clearBookingButton} from './native-center.js'
import {copy} from './native-visitor-assets.js'
import {launcherStyle} from './native-launcher-style.js'

const avatar = new URL('./native-avatar.png',import.meta.url).href
const logo = new URL('./native-wordmark.svg',import.meta.url).href
const themes = ['light','neutral','dark','static-white','static-purple','static-dark-purple','static-black','static-light-blue','static-azure']

// The original niwa-embed.liquid morph branch. Layout variables follow the same
// three breakpoints as the embed. Copy and per-merchant values are assigned as text.
export function visitorMarkup(host,style,{widget,store},locale,ajax,managed=false,signal,words={},inline=false) {
  const portrait=managed && widget.avatar || avatar
  const center=!inline && widget.center===true
  const launch=!inline && !center && ['dot','head'].includes(widget.launch)?widget.launch:'pill'
  const prefix=center?'niwa-center':'niwa-morph'
  const t = copy[locale.toLowerCase().split('-')[0]] || copy.en
  const agency = widget.agency
  const label = words.launch || widget.label || t.launcher_text
  const mobile = words.launch || widget.label || 'Niwa AI'
  const placeholder = words.message || widget.placeholder || t.placeholder
  const positions = {desktop:widget.cornerDesktop,tablet:widget.cornerTablet,mobile:widget.cornerPhone}
  const config = {
    ajax,nonce:'sdk-local',action:'niwa_ai_chat',language:locale,delay:500,
    default_avatar_url:avatar,avatar_url:portrait,wordmark_url:logo,
    greeting:widget.greet,banner_message:t.banner,chat_theme_mode:[...themes,'auto'].includes(widget.theme) ? widget.theme : 'neutral',
    chat_theme_options:themes,storage_key:'niwa_ai_chat_history_v1',
    product_card:{action_mode:'catalog'},labels:{catalog_cta:agency.bookingLabel,view_product:agency.details,
      ...(t===copy.sr && {product_description:'Opis',close_product:'Zatvori',wishlist_product:'Sačuvaj uslugu'})},
    launcher_text:label,launcher_style:launch,
    leave_stoper:{enabled:false},centerstage_mode:center
  }
  // A paused calendar remains mounted for the next open. Its empty dock must not push the closed pill down.
  // A site's own image rules must not reshape the logo and the portrait.
  let css = `
.niwa-widget :is(.niwa-morph__wordmark,.niwa-welcome__icon img,.niwa-message__avatar img,.niwa-typing__avatar img){aspect-ratio:auto!important;background:none!important;object-fit:contain!important;margin:0!important}
.niwa-widget .niwa-morph__wordmark{border-radius:0!important;width:auto!important;height:10px!important;max-width:none!important}
.niwa-widget .niwa-welcome__icon img{width:100%!important;height:100%!important}
.niwa-widget :is(.niwa-message__avatar,.niwa-typing__avatar) img{width:28px!important;height:28px!important}
.niwa-widget .niwa-scheduler-dock:has(>.niwa-scheduler[hidden]){display:none}
.niwa-scheduler__contact .niwa-scheduler__form-error{color:var(--niwa-scheduler-text);font-weight:650;overflow-wrap:anywhere;transition:none}
.niwa-scheduler__contact .niwa-scheduler__field--checkbox{align-items:start;font-size:12px;color:var(--niwa-scheduler-text);gap:8px}
.niwa-scheduler__contact .niwa-scheduler__checkbox{appearance:none!important;display:grid!important;place-items:center;padding:0!important;margin:0!important;border:1px solid currentColor!important;border-radius:4px!important;background:transparent!important;color:var(--niwa-scheduler-text)!important;cursor:pointer}
.niwa-scheduler__contact .niwa-scheduler__checkbox:checked{background:#5542bf!important;border-color:#5542bf!important}
.niwa-scheduler__contact .niwa-scheduler__checkbox:checked::after{content:"";width:11px;height:9px;background:#fff;clip-path:polygon(0 47%,13% 31%,39% 61%,86% 0,100% 14%,39% 100%)}
.niwa-widget .niwa-scheduler__contact :is([aria-invalid=true],.niwa-scheduler__checkbox:focus-visible){outline:2px solid var(--niwa-scheduler-text)!important;outline-offset:-2px}
`
  for (const [device,offset,panelWidth,panelHeight,media] of [
    ['desktop',24,380,680,''],['tablet',20,340,560,'(min-width:481px) and (max-width:1024px)'],
    ['mobile',16,95,95,'(max-width:480px)']
  ]) {
    const sizes = widget.sizes?.[device==='mobile'?'phone':device] || {}
    const size = (name,fallback) => Number.isFinite(sizes[name]) ? sizes[name] : fallback
    const position = ['bl','br','tl','tr'].includes(positions[device]) ? positions[device] : config.launcher_desktop?.position || 'br'
    const x = size('x',offset), y = size('y',offset), h = size('height',48)
    const pw = size('panelWidth',center && device!=='mobile'?494:panelWidth), ph = size('panelHeight',panelHeight)
    const launcher={x,y,position,h}
    config['launcher_'+device] = launcher
    config[device] = {w:pw,h:ph}
    if(center){
      if(device==='mobile')config.mobile.fullscreen=widget.full!==false
      const rules=centerRules(launcher,config[device],device==='mobile')
      css+=media?'@media'+media+'{'+rules+'}':rules
      continue
    }
    const edges = position[0]==='b' ? 'bottom:'+y+'px;top:auto;' : 'top:'+y+'px;bottom:auto;'
    const side = position[1]==='l' ? 'left:'+x+'px;right:auto;' : 'right:'+x+'px;left:auto;'
    const rule = '.niwa-widget .niwa-morph{'+edges+side+'--niwa-launcher-height:'+h+'px;height:var(--niwa-launcher-height,'+h+'px)}'
    if (device==='mobile') {
      config.mobile.fullscreen = widget.full !== false
      css += '.niwa-widget .niwa-morph{--niwa-mobile-flyout-width:'+pw+'vw;--niwa-mobile-flyout-height-fallback:'+ph+'vh;--niwa-mobile-flyout-height:'+ph+'dvh}'
    }
    const open = device==='mobile' ? '' : '.niwa-widget .niwa-morph.niwa-morph--open{width:'+pw+'px;height:'+ph+'px;max-height:var(--niwa-flyout-max-height,85vh)}'
    css += media ? '@media'+media+'{'+rule+open+'}' : rule+open
  }
  // The chat file replaces the first part with the complete original style sheet when it arrives.
  style.textContent = launcherStyle.replaceAll('url(niwa-grain.png)','url("'+new URL('./native-grain.png',import.meta.url).href+'")') + css
  config.layout = css
  host.className = 'niwa-widget niwa-widget--floating niwa-widget--frontend-shell'
  // The original theme switcher follows the device from here on.
  host.dataset.niwaTheme = config.chat_theme_mode!=='auto' ? config.chat_theme_mode : matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'
  if(!center)Object.assign(host.dataset,{
    niwaCornerDesktop:config.launcher_desktop.position,
    niwaCornerTablet:config.launcher_tablet.position,
    niwaCornerMobile:config.launcher_mobile.position
  })
  host.dataset.clarityMask = 'true'
  host.lang = locale
  // The page decides the direction. Every message still follows its own writing.
  host.dir = getComputedStyle(document.body).direction
  const left = !center && config.launcher_desktop.position==='bl'
  const suffix = left ? 'Left' : ''
  const panelId=center?'niwaCenter':'niwaMorph'+suffix
  const pillId=center?'niwaCenterPill':'niwaChathead'+suffix
  const inputBase=center?'niwaCenter':'niwaChathead'
  const badgeId=center?'niwaCenterBadge':'niwaBadge'+suffix
  host.innerHTML = `
    <div class="${prefix}${left?' niwa-morph--left':''}${launch==='pill'?'':' niwa-morph--'+launch}" id="${panelId}">
      <div class="${prefix}__chat">
        <div class="${prefix}__header">
          <img alt="Niwa" class="niwa-morph__wordmark" width="40" height="10" loading="lazy">
          <button type="button" class="${prefix}__close${left?' niwa-morph__close--left':''}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
        <div class="${prefix}__body" role="log" aria-live="polite" aria-relevant="additions">
          <div class="niwa-welcome">
            <div class="niwa-welcome__icon" aria-hidden="true"><img alt="" width="64" height="64" loading="lazy"></div>
            <div class="niwa-welcome__text"></div>
          </div>
        </div>
      </div>
      <div class="${prefix}__pill" id="${pillId}" role="button" tabindex="0" data-launcher-style="${launch}">
        <span class="niwa-morph__orb" aria-hidden="true"><span class="niwa-orb"></span></span>
        <span class="${prefix}__label"></span><span class="${prefix}__badge" id="${badgeId}"></span>
        <div class="${prefix}__input">
          <textarea class="${prefix}__textarea" id="${inputBase}Input${suffix}" name="message" rows="1" maxlength="600"></textarea>
          ${center?'</div>':''}
          <button class="${prefix}__send ${prefix}__send--disabled" id="${inputBase}Send${suffix}" type="button">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path d="M16 22L16 10M16 10L11 15M16 10L21 15" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
        ${center?'':'</div>'}
      </div>
    </div>`
  const $ = selector => host.querySelector(selector)
  const morph=$('.'+prefix), pill=$('.'+prefix+'__pill')
  if(center){
    clearBookingButton(morph,store?.id,config,signal)
    if(config.chat_theme_mode==='dark')morph.style.setProperty('--niwa-color-message-time','#fff')
    if(/^#[a-f0-9]{6}$/i.test(widget.arrowColor))$('.niwa-center__send svg').style.color=widget.arrowColor
  }
  morph.setAttribute('aria-label',t.open_label)
  pill.setAttribute('aria-label',t.open_label)
  Object.assign(pill.dataset,{launcherText:label,launcherTextMobile:mobile})
  $('.'+prefix+'__label').textContent = label
  $('.niwa-morph__wordmark').src = logo
  $('.'+prefix+'__close').setAttribute('aria-label',t.close_label)
  const image=$('.niwa-welcome__icon img')
  image.referrerPolicy='no-referrer'
  const setPortrait=url=>{
    if(launch==='head')morph.style.setProperty('--niwa-head-image','url('+JSON.stringify(url)+')')
    image.src=url
  }
  if(portrait!==avatar)image.addEventListener('error',()=>setPortrait(avatar),{once:true})
  // A launcher that shows the portrait needs it now. Otherwise it waits for the open chat.
  if(launch==='head')image.loading='eager'
  setPortrait(portrait)
  if(managed){
    if(/^#[a-f0-9]{6}$/i.test(widget.labelColor))$('.'+prefix+'__label').style.setProperty('color',widget.labelColor,'important')
    if(/^#[a-f0-9]{6}$/i.test(widget.placeholderColor))host.style.setProperty('--niwa-placeholder-color',widget.placeholderColor)
  }
  $('.niwa-welcome__text').textContent = t.banner
  $('textarea').placeholder = placeholder
  $('textarea').setAttribute('aria-label',placeholder)
  $('.'+prefix+'__send').setAttribute('aria-label',t.send)
  if(inline){
    // The same body and composer in the platform's always-open shortcode layout.
    host.className='niwa-widget niwa-widget--inline'
    const body=$('.niwa-morph__body'),input=$('.niwa-morph__input')
    body.classList.add('niwa-shortcode__body')
    input.className='niwa-shortcode__input'
    morph.className='niwa-shortcode'
    morph.setAttribute('role','region')
    morph.setAttribute('aria-label','Niwa AI')
    morph.replaceChildren(body,input)
    config.labels.message_placeholder=placeholder
  }
  return config
}
