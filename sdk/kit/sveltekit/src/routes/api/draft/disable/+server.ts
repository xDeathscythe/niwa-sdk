import { redirect } from '@sveltejs/kit'
import { stopPreview } from '../../../../server/preview.ts'
import type { RequestHandler } from './$types'

const stop: RequestHandler = ({ cookies }) => {
  stopPreview(cookies)
  redirect(303, '/')
}

// The Studio opens the address, the bar on the page sends a form.
export { stop as GET, stop as POST }
