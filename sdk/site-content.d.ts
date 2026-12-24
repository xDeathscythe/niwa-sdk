import type {NiwaOptions} from './index.js'
export interface SlotValue {text?:string;href?:string;src?:string;alt?:string}
/** Applies the owner's published text, links and images to elements marked with data-niwa-slot. The Niwa widget already calls it. */
export declare function mountSiteContent(options:Pick<NiwaOptions,'base'|'store'>):{
  ready:Promise<void>;refresh():Promise<void>;destroy():void
}
/** For server rendering. Returns the published values for one page language, or no values when Niwa is unavailable. */
export declare function loadSiteContent(options:Pick<NiwaOptions,'base'|'store'> & {language?:string}):Promise<Record<string,SlotValue>>
