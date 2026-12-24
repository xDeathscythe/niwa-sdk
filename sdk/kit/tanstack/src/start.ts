import { createMiddleware, createStart } from '@tanstack/react-start'
import { before, withHeaders } from './server/before.ts'

/** Runs around every route: password, language, Markdown and the headers of every answer. */
const everyRequest = createMiddleware().server(async ({ request, next }) => {
  const early = await before(request)
  if (early) return withHeaders(early)
  const result = await next()
  return { ...result, response: withHeaders(result.response) }
})

export const startInstance = createStart(() => ({ requestMiddleware: [everyRequest] }))
