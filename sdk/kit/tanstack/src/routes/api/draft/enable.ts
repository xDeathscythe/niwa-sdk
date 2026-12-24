import { createFileRoute } from '@tanstack/react-router'
import { startPreview } from '../../../server/preview.ts'

export const Route = createFileRoute('/api/draft/enable')({
  server: { handlers: { GET: ({ request }) => startPreview(request) } },
})
