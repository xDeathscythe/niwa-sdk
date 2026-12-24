import { clearContent } from '../server/load.ts'
import { revalidate } from '../server/webhook.ts'
import type { Route } from './+types/revalidate'

export const action = ({ request }: Route.ActionArgs) => revalidate(request, clearContent)
