import { createHmac, timingSafeEqual } from 'node:crypto'
import { validatePreviewUrl } from '@sanity/preview-url-secret'
import { client } from './client.ts'
import { origin } from './site-url.ts'

/** Nobody can make this value without the read token. A new token ends every preview. */
const proof = () => {
  const token = process.env.SANITY_READ_TOKEN
  return token ? createHmac('sha256', token).update('preview').digest('hex') : null
}

/** An editor looks at unpublished content. */
export function isPreview(request: Request) {
  const given = /(?:^|;\s*)site-preview=([0-9a-f]{64})(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1]
  const expected = given && proof()
  return Boolean(expected && timingSafeEqual(Buffer.from(given), Buffer.from(expected)))
}

const redirect = (status: number, location: string, cookie: string) => {
  // The Studio can be on another domain, and it shows the site in a frame.
  const rules = origin.startsWith('https:') ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax'
  return new Response(null, {
    status,
    headers: {
      location,
      'set-cookie': `site-preview=${cookie}; Path=/; HttpOnly; ${rules}`,
      'cache-control': 'no-store',
    },
  })
}

/** The Studio opens this with a secret that Sanity made for one signed-in editor. */
export async function startPreview(request: Request) {
  const value = proof()
  if (!value) return new Response('SANITY_READ_TOKEN is missing', { status: 503 })
  const { isValid, redirectTo = '/' } = await validatePreviewUrl(client, request.url)
  if (!isValid) return new Response('Wrong secret', { status: 401 })
  return redirect(307, redirectTo, value)
}

export const stopPreview = () => redirect(303, '/', '; Max-Age=0')
