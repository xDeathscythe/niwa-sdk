import { createFileRoute } from '@tanstack/react-router'
import { sitemap } from '../server/files.ts'

export const Route = createFileRoute('/sitemap.xml')({ server: { handlers: { GET: () => sitemap() } } })
