import { startPreview } from '../server/preview.ts'
import type { Route } from './+types/draft-enable'

export const loader = ({ request }: Route.LoaderArgs) => startPreview(request)
