'use client'

import {useEffect} from 'react'
import {mountNativeVisitor} from './native-visitor.js'

// One instance owns the site-wide launcher and any matching booking buttons.
export function NiwaAppointments({workspaceBase,store,serviceId,locale,calendarTheme,analyticsConsent,referralConsent,measurement}){
  // An inline object is new on every render. Its content decides.
  const ids=JSON.stringify(measurement)
  useEffect(()=>{
    const widget=mountNativeVisitor({base:location.origin,workspaceBase,store,serviceId,locale,calendarTheme,analyticsConsent,referralConsent,
      measurement:ids && JSON.parse(ids)})
    return ()=>widget.destroy()
  },[workspaceBase,store,serviceId,locale,calendarTheme,analyticsConsent,referralConsent,ids])
  return null
}
