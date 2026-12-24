import { defaultLanguage, languageIds } from '../../sanity/languages.ts'
import { llms } from '../server/files.ts'
import type { Route } from './+types/llms'

export function loader({ params: { language = defaultLanguage } }: Route.LoaderArgs) {
  return languageIds.includes(language) ? llms(language) : new Response('Not found', { status: 404 })
}
