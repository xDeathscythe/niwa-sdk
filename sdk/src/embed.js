import {createNiwa,priceLabel} from '../api.js'
import {groupOffers,offerCard,offerName} from '../offers.js'
import {mountVisitor} from '../visitor-mount.js'
import {captureCartLink} from '../recovery-link.js'
import {captureCheck} from '../check.js'

captureCheck()
captureCartLink()
const script = document.currentScript
// build.mjs puts the address of the matching chat file here.
const chat = new URL(typeof NIWA_CHAT === 'string' ? NIWA_CHAT : '/niwa-chat.js',script.src).href
const mountNiwa = options => mountVisitor({...options,shop:true},() => import(chat))
window.Niwa = {mountNiwa, createNiwa, priceLabel, groupOffers, offerName, offerCard}
if (script?.dataset.store) {
  const {store, locale, product, analyticsConsent, target} = script.dataset
  const start = () => {
    window.Niwa.widget = mountNiwa({base:new URL(script.src).origin, store, locale, product, target, analyticsConsent:analyticsConsent === 'true',
      measurement:script.dataset.clickIdConsent==='true'?{clickIds:{consent:true}}:undefined,
      sessionStorage:script.dataset.sessionStorage!=='false'})
  }
  if (document.body && (!target || document.readyState!=='loading')) start()
  else document.addEventListener('DOMContentLoaded', start, {once:true})
}
