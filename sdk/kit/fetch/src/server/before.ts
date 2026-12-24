// What happens to a request before a route answers it, and to the answer after that.
import { markdown } from './files.ts'
import { gate, securityHeaders } from './gate.ts'
import { route } from './route.ts'

const redirect = (location: string, status: number) =>
  new Response(null, { status, headers: { location, 'cache-control': 'no-store' } })

/** Password, address, language and Markdown. Returns null when a route has to answer. */
export function before(request: Request): Response | Promise<Response> | null {
  const refused = gate(request)
  if (refused) return refused
  const { pathname, search } = new URL(request.url)
  // One address per page. It also keeps "//example.org" out of every redirect.
  const clean = pathname.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1')
  if (clean !== pathname) return redirect(clean + search, 308)
  const result = route(request)
  switch (result.type) {
    case 'invalid':
      return new Response('Bad request', { status: 400 })
    case 'redirect':
      return redirect(result.to, result.status)
    case 'markdown':
      return markdown(result.path)
    default:
      return null
  }
}

export function withHeaders(answer: Response) {
  // Some answers have headers that cannot change.
  const response = new Response(answer.body, answer)
  for (const [name, value] of Object.entries(securityHeaders)) response.headers.set(name, value)
  // The same address answers with Markdown when a client asks for it.
  if (response.headers.get('content-type')?.startsWith('text/html')) response.headers.append('vary', 'Accept')
  return response
}
