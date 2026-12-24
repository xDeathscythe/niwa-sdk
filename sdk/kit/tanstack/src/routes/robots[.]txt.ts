import { createFileRoute } from '@tanstack/react-router'
import { robots } from '../server/files.ts'

export const Route = createFileRoute('/robots.txt')({ server: { handlers: { GET: () => robots() } } })
