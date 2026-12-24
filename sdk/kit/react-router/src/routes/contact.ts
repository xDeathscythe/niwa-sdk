import { contact } from '../server/contact.ts'
import type { Route } from './+types/contact'

export const action = ({ request }: Route.ActionArgs) => contact(request)
