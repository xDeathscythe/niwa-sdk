export interface VisitorOptions {
  base:string; store:string; locale?:string
  target?:string
  /** Set false to disable same-tab chat continuity. */
  sessionStorage?:boolean
  /** Trusted Niwa SDK origin for a native booking service. */
  bookingBase?:string
  /** Connect the merchant's registered workspace for settings, text, staff and appointments. */
  workspaceBase?:string
  /** Select a published workspace service without an agency backend on the site. */
  serviceId?:string
  /** Full-screen calendar only. Embedded appointments inherit the chat theme. */
  calendarTheme?:'light'|'neutral'|'dark'|'static-white'|'static-purple'|'static-dark-purple'|'static-black'|'static-light-blue'|'static-azure'
  /** Send public activity and link appointments only after the visitor opts in. */
  analyticsConsent?:boolean
  measurement?:import('./index.js').MeasurementPermission
  /** Separate permission to credit an agent referral on the selected appointment. */
  referralConsent?:boolean
  /** The site's own cart. Niwa checks each change, then calls these functions in the visitor's browser. Needs `workspaceBase`. */
  cart?:import('./index.js').SiteCart
  onBook?:()=>void; onBookingOpen?:()=>void
}
export declare function mountNativeVisitor(options:VisitorOptions):{
  open():void;close():void;openBooking():void;destroy():void;ready:Promise<unknown>
}
