import type { APIRoute } from 'astro'
import { contact } from '../../server/contact.ts'

export const POST: APIRoute = ({ request }) => contact(request)
