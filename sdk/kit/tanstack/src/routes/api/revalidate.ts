import { createFileRoute } from '@tanstack/react-router'
import { clearContent } from '../../server/load.ts'
import { revalidate } from '../../server/webhook.ts'

export const Route = createFileRoute('/api/revalidate')({
  server: { handlers: { POST: ({ request }) => revalidate(request, clearContent) } },
})
