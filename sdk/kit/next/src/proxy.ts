import { type NextRequest, NextResponse } from 'next/server'
import { gate } from './server/gate.ts'
import { route } from './server/route.ts'

export function proxy(request: NextRequest) {
  const refused = gate(request)
  if (refused) return refused
  const next = route(request)
  switch (next.type) {
    case 'invalid':
      return new Response('Bad request', { status: 400 })
    case 'pass':
      return NextResponse.next()
    case 'redirect':
      return NextResponse.redirect(new URL(next.to, request.url), {
        status: next.status,
        // The homepage redirect depends on the visitor.
        headers: next.status === 307 ? { 'cache-control': 'no-store' } : {},
      })
    case 'markdown': {
      const url = request.nextUrl.clone()
      url.pathname = `/api/markdown${next.path === '/' ? '' : next.path}`
      return NextResponse.rewrite(url)
    }
    default: {
      // The language is the first segment of every route in src/app, also when the address has no prefix.
      // A clone of nextUrl stays inside this server. A new URL could look like another host.
      const url = request.nextUrl.clone()
      url.pathname =
        next.path.startsWith(`/${next.language}/`) || next.path === `/${next.language}`
          ? next.path
          : `/${next.language}${next.path}`
      return NextResponse.rewrite(url)
    }
  }
}

export const config = { matcher: ['/((?!_next/|_vercel/|seed/).*)'] }
