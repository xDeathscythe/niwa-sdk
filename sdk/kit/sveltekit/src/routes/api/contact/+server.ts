import { contact } from '../../../server/contact.ts'
import type { RequestHandler } from './$types'

export const POST: RequestHandler = ({ request }) => contact(request)
