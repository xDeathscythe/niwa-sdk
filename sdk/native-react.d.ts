import type {VisitorOptions} from './native-visitor.js'

export type AppointmentOptions = Required<Pick<VisitorOptions,'workspaceBase'|'store'|'serviceId'>> &
  Pick<VisitorOptions,'locale'|'calendarTheme'|'analyticsConsent'|'referralConsent'|'measurement'>
export declare function NiwaAppointments(options:AppointmentOptions): null
