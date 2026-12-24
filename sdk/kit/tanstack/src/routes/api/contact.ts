import { createFileRoute } from '@tanstack/react-router'
import { contact } from '../../server/contact.ts'

export const Route = createFileRoute('/api/contact')({
  server: { handlers: { POST: ({ request }) => contact(request) } },
})
