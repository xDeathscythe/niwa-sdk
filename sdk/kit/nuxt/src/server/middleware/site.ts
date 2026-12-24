import { defineHandler } from 'nuxt/server'
import { markdown } from '../files.ts'
import { gate, securityHeaders } from '../gate.ts'
import { isPreview } from '../preview.ts'
import { route } from '../route.ts'
import { getView } from '../view.ts'

export default defineHandler((event) => {
  for (const [name, value] of Object.entries(securityHeaders)) event.res.headers.set(name, value)
  const refused = gate(event.req)
  if (refused) return refused
  // The page asks for its content through this function. Vue and the API routes are two bundles, and the
  // webhook can only clear the cache of its own.
  event.context.view = () => getView(event.url.pathname, isPreview(event))

  const redirect = (location: string, status: number) =>
    new Response(null, { status, headers: { location, 'cache-control': 'no-store' } })
  const result = route(event.req)
  if (result.type === 'invalid') return new Response('Bad request', { status: 400 })
  if (result.type === 'redirect') return redirect(result.to, result.status)
  if (result.type === 'markdown') return markdown(result.path)
  // Files in public never get here. Nitro would answer this missing one with an empty picture.
  if (event.url.pathname === '/favicon.ico') return new Response('Not found', { status: 404 })
  if (result.type === 'page') {
    if (result.path !== '/' && result.path.endsWith('/'))
      return redirect(result.path.replace(/\/+$/, '') + event.url.search, 308)
    event.res.headers.append('vary', 'Accept')
  }
})
