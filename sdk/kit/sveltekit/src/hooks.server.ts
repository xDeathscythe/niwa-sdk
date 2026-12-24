import type { Handle } from '@sveltejs/kit/hooks'
import { languageOf } from '../sanity/languages.ts'
import { markdown } from './server/files.ts'
import { gate, securityHeaders } from './server/gate.ts'
import { isPreview } from './server/preview.ts'
import { route } from './server/route.ts'

export const handle: Handle = async ({ event, resolve }) => {
  const answer = gate(event.request) ?? (await decide())
  // A redirect made by Response.redirect has headers that cannot change.
  const response = new Response(answer.body, answer)
  for (const [name, value] of Object.entries(securityHeaders)) response.headers.set(name, value)
  return response

  async function decide() {
    const result = route(event.request)
    event.locals.draft = isPreview(event.cookies)
    if (result.type === 'invalid') return new Response('Bad request', { status: 400 })
    if (result.type === 'redirect')
      return new Response(null, {
        status: result.status,
        headers: { location: result.to, 'cache-control': 'no-store' },
      })
    if (result.type === 'markdown') return markdown(result.path)
    const language = languageOf(event.url.pathname)
    const page = await resolve(event, { transformPageChunk: ({ html }) => html.replace('%language%', language) })
    if (result.type === 'page') page.headers.append('vary', 'Accept')
    return page
  }
}
