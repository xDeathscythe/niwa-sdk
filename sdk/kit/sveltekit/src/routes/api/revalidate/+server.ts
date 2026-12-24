import { clearContent } from '../../../server/load.ts'
import { revalidate } from '../../../server/webhook.ts'
import type { RequestHandler } from './$types'

export const POST: RequestHandler = ({ request }) => revalidate(request, clearContent)
