// Starts the built site. During development Vite does this itself (see vite.config.ts).
import { readFileSync } from 'node:fs'
import { type ServerMiddleware, serve } from 'srvx'
import { staticMiddleware } from 'srvx/static'
import { respond } from './entry-server.tsx'

const dir = 'dist/client'
const files = staticMiddleware({ dir })
// Vite puts a hash into the names in this folder.
const hashed = staticMiddleware({ dir, maxAge: 31_536_000, immutable: true })
/** index.html and studio.html are templates. Nobody gets them as they are. */
const isTemplate = (path: string) => /^\/(?:(?:index|studio)(?:\.html)?)?$/.test(path)

const statics: ServerMiddleware = (request, next) => {
  const { pathname } = new URL(request.url)
  if (isTemplate(pathname)) return next()
  return (pathname.startsWith('/assets/') ? hashed : files)(request, next)
}

const template = (file: string) => readFileSync(`${dir}/${file}`, 'utf8')

serve({ middleware: [statics], fetch: (request) => respond(request, template) })
