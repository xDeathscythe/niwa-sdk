import { createHmac, timingSafeEqual } from 'node:crypto'
import type { AstroCookies } from 'astro'
import { origin } from './site-url.ts'

const name = 'site-preview'
/** Nobody can make this value without the read token. A new token ends every preview. */
const proof = () => {
  const token = process.env.SANITY_READ_TOKEN
  return token ? createHmac('sha256', token).update('preview').digest('hex') : null
}

export function isPreview(cookies: AstroCookies) {
  const given = cookies.get(name)?.value
  const expected = given && proof()
  return Boolean(
    given && expected && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected)),
  )
}
// The Studio can be on another domain, and it shows the site in a frame.
const secure = origin.startsWith('https:')
const options = { path: '/', httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', partitioned: secure } as const

export const startPreview = (cookies: AstroCookies) => cookies.set(name, String(proof()), options)
export const stopPreview = (cookies: AstroCookies) => cookies.set(name, '', { ...options, maxAge: 0 })
