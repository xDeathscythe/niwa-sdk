import type {ReactElement} from 'react'
import type {NiwaOptions,WidgetOptions} from './index.js'
export declare function Niwa(options: WidgetOptions): null
export declare function NiwaDashboard(options: NiwaOptions & {title?:string; height?:number; page?:'commerce'|'dashboard'|'assistant'|'conversion'|'conversations'|'contacts'|'bookings'|'content'|'pa'|'mcp'|'analytics'|'settings'|'setup';tab?:string}): ReactElement
