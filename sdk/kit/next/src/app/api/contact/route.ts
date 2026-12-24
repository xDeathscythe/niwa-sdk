import { contact } from '../../../server/contact.ts'

export const POST = (request: Request) => contact(request)
