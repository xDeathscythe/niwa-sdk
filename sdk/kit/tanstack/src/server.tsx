// Turns a route into HTML. The handler of TanStack Start would also send the content of the page a second time,
// for a React that never starts in the browser.
import { defineHandlerCallback, getSsrStatus } from '@tanstack/react-router/ssr/server'
import { createStartHandler, StartServer } from '@tanstack/react-start/server'
import { createServerEntry } from '@tanstack/react-start/server-entry'
import { renderToString } from 'react-dom/server'

const render = defineHandlerCallback(({ router, responseHeaders }) => {
  try {
    const html = renderToString(<StartServer router={router} />)
    return new Response(`<!doctype html>${html}`, { status: getSsrStatus(router), headers: responseHeaders })
  } finally {
    router.serverSsr?.cleanup()
  }
})

export default createServerEntry({ fetch: createStartHandler(render) })
