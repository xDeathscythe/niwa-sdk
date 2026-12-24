import { defineHandler, sendRedirect } from 'nuxt/server'
import { stopPreview } from '../../preview.ts'

// The Studio opens the address, the bar on the page sends a form.
export default defineHandler((event) => {
  stopPreview(event)
  return sendRedirect(event, '/', 303)
})
