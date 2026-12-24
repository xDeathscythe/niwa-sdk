import { defaultLanguage, languageIds } from '../../sanity/languages.ts'
import { feed } from '../server/files.ts'
import type { Route } from './+types/feed'

export function loader({ params: { language = defaultLanguage } }: Route.LoaderArgs) {
  return languageIds.includes(language) ? feed(language) : new Response('Not found', { status: 404 })
}
