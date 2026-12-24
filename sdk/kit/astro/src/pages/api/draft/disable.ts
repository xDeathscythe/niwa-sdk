import type { APIRoute } from 'astro'
import { stopPreview } from '../../../server/preview.ts'

const stop: APIRoute = ({ cookies, redirect }) => {
  stopPreview(cookies)
  return redirect('/', 303)
}

// The Studio opens the address, the bar on the page sends a form.
export { stop as GET, stop as POST }
