import { createFileRoute } from '@tanstack/react-router'
import { stopPreview } from '../../../server/preview.ts'

export const Route = createFileRoute('/api/draft/disable')({
  // The Studio opens the address, the bar on the page sends a form.
  server: { handlers: { GET: () => stopPreview(), POST: () => stopPreview() } },
})
