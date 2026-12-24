import { validatePreviewUrl } from '@sanity/preview-url-secret'
import { defineHandler, sendRedirect } from 'nuxt/server'
import { client } from '../../client.ts'
import { startPreview } from '../../preview.ts'

// The Studio opens this with a secret that Sanity made for one signed-in editor.
export default defineHandler(async (event) => {
  if (!process.env.SANITY_READ_TOKEN) return new Response('SANITY_READ_TOKEN is missing', { status: 503 })
  const { isValid, redirectTo = '/' } = await validatePreviewUrl(client, event.req.url)
  if (!isValid) return new Response('Wrong secret', { status: 401 })
  startPreview(event)
  return sendRedirect(event, redirectTo, 307)
})
