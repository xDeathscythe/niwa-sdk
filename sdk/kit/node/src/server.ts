// Starts the built site. During development Vite runs src/app.tsx itself.
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { compress } from 'hono/compress'
import app from './app.tsx'
import { cleanPath } from './server/content.ts'

// Files get their readable name, so a picture may be called "über.jpg".
const server = new Hono({ getPath: (request) => cleanPath(new URL(request.url).pathname) })
server.use(compress())
server.use(
  serveStatic({
    root: 'dist/client',
    onFound: (_, c) => {
      // Vite puts a hash into these names.
      if (c.req.path.startsWith('/assets/')) c.header('cache-control', 'public, max-age=31536000, immutable')
      // An SVG names its encoding itself. Hono would add one.
      if (c.req.path.endsWith('.svg')) c.header('content-type', 'image/svg+xml')
    },
  }),
)
server.route('/', app)

serve(
  { fetch: server.fetch, port: Number(process.env.PORT || 3000), hostname: process.env.HOST || undefined },
  ({ address, port }) => console.log(`Listening on ${address}, port ${port}`),
)
