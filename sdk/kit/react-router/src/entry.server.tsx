// Turns a route into HTML and adds src/entry.client.ts to it.
import { renderToReadableStream } from 'react-dom/server'
import { type EntryContext, ServerRouter } from 'react-router'

export default async function handleRequest(request: Request, status: number, headers: Headers, context: EntryContext) {
  const { entry, hmr } = context.manifest
  const html = await renderToReadableStream(<ServerRouter context={context} url={request.url} />, {
    // The first two exist only during development.
    bootstrapModules: [...(import.meta.env.DEV ? ['/@vite/client'] : []), ...(hmr ? [hmr.runtime] : []), entry.module],
  })
  headers.set('content-type', 'text/html; charset=utf-8')
  return new Response(html, { status, headers })
}
