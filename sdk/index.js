import {createNiwa,priceLabel} from './api.js'
import {groupOffers,offerName} from './offers.js'
import {mountVisitor} from './visitor-mount.js'

export {createNiwa,priceLabel,groupOffers,offerName}

// The launcher is part of the page. The chat is a separate file that loads when the visitor opens it or the browser is idle.
export const mountNiwa=options=>mountVisitor({...options,shop:true},()=>import('./chat.js'))
