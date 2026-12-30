import type {VisitorOptions} from './native-visitor.js'

export type AppointmentOptions = Required<Pick<VisitorOptions,'workspaceBase'|'store'|'serviceId'>> &
  Pick<VisitorOptions,'locale'|'target'|'calendarTheme'|'analyticsConsent'|'sessionStorage'|'referralConsent'|'measurement'>
export declare function NiwaAppointments(options:AppointmentOptions): null
