import type { APIRoute } from 'astro'
import { defaultLanguage, languageIds } from '../../../sanity/languages.ts'
import { llms } from '../../server/files.ts'

export const GET: APIRoute = ({ params }) => {
  const language = params.lang ?? defaultLanguage
  return languageIds.includes(language) ? llms(language) : new Response('Not found', { status: 404 })
}
