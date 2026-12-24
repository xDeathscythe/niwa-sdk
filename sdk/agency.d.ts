import type {WidgetPreferences} from './index.js'

export interface AgencyTopic {label:string; answer:string; url:string}
interface AgencyProfile {name:string; greeting:string; bookingLabel:string; topics:AgencyTopic[]}
export type AgencyOptions = {
  store:string
  origin:string
  copy:{bookingNote?:string;phoneHint?:string;more:string;details:string;privacy?:string;invalid:string;private:string;busy:string;fallback:string;unavailable:string}
  widget?:WidgetPreferences
  match:(message:string,topics:{label:string;answer:string;path:string}[])=>number|Promise<number>
  services?: Array<{id:string;title:string;description:string;url:string;image:string;priceLabel:string;topics:number[]}>
  bookingTopics?: number[]
  limit?:number
} & (
  | {bookingService:string; profile:AgencyProfile & {bookingUrl?:never}; appointments?:never}
  | {bookingService?:never; profile:AgencyProfile & {bookingUrl:string}; appointments?:ReturnType<typeof import('./appointments.js').appointmentHandler>}
)
export declare function agencyHandler(options:AgencyOptions): (req:{method:string;path:string;body?:unknown;ip?:string;get(name:string):string|undefined;is(type:string):string|false|null},res:{set(headers:Record<string,string>):unknown;status(n:number):unknown;json(data:unknown):unknown})=>Promise<unknown>
