import { validatePreviewUrl } from '@sanity/preview-url-secret'
import { redirect } from '@sveltejs/kit'
import { client } from '../../../../server/client.ts'
import { startPreview } from '../../../../server/preview.ts'
import type { RequestHandler } from './$types'

// The Studio opens this with a secret that Sanity made for one signed-in editor.
export const GET: RequestHandler = async ({ request, cookies }) => {
  if (!process.env.SANITY_READ_TOKEN) return new Response('SANITY_READ_TOKEN is missing', { status: 503 })
  const { isValid, redirectTo = '/' } = await validatePreviewUrl(client, request.url)
  if (!isValid) return new Response('Wrong secret', { status: 401 })
  startPreview(cookies)
  redirect(307, redirectTo)
}
