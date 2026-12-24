import type { APIRoute } from 'astro'
import { clearContent } from '../../server/load.ts'
import { revalidate } from '../../server/webhook.ts'

export const POST: APIRoute = ({ request }) => revalidate(request, clearContent)
