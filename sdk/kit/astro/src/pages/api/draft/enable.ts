import { validatePreviewUrl } from '@sanity/preview-url-secret'
import type { APIRoute } from 'astro'
import { client } from '../../../server/client.ts'
import { startPreview } from '../../../server/preview.ts'

// The Studio opens this with a secret that Sanity made for one signed-in editor.
export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  if (!process.env.SANITY_READ_TOKEN) return new Response('SANITY_READ_TOKEN is missing', { status: 503 })
  const { isValid, redirectTo = '/' } = await validatePreviewUrl(client, request.url)
  if (!isValid) return new Response('Wrong secret', { status: 401 })
  startPreview(cookies)
  return redirect(redirectTo, 307)
}
