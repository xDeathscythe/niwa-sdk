import {mountVisitor} from './visitor-mount.js'

/** The same chat for appointment sites and agencies that keep their own backend. */
export const mountNativeVisitor=options=>mountVisitor(options,()=>import('./chat.js'))
