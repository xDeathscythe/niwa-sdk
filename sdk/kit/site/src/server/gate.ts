import { createHash, timingSafeEqual } from 'node:crypto'

const digest = (value: string) => createHash('sha256').update(value).digest()

/** With SITE_PASSWORD="user:password" the whole site asks for it. Returns the refusal, or null to go on. */
export function gate(request: Request): Response | null {
  const expected = process.env.SITE_PASSWORD
  if (!expected) return null
  // Sanity signs this request itself.
  if (new URL(request.url).pathname === '/api/revalidate') return null
  const [scheme, value] = (request.headers.get('authorization') ?? '').split(' ')
  const given = scheme?.toLowerCase() === 'basic' ? Buffer.from(value ?? '', 'base64').toString('utf8') : ''
  if (timingSafeEqual(digest(given), digest(expected))) return null
  return new Response('Password required', {
    status: 401,
    headers: { 'www-authenticate': 'Basic realm="Preview", charset="UTF-8"', 'cache-control': 'no-store' },
  })
}

/** Headers for every answer. The Studio shows the site in a frame on the same origin. */
export const securityHeaders = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'permissions-policy': 'camera=(), geolocation=()',
}
