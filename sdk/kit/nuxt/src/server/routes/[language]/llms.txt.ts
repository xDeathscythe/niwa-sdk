import { defineHandler, getRouterParam } from 'nuxt/server'
import { languageIds } from '../../../../sanity/languages.ts'
import { llms } from '../../files.ts'

export default defineHandler((event) => {
  const language = getRouterParam(event, 'language') ?? ''
  return languageIds.includes(language) ? llms(language) : new Response('Not found', { status: 404 })
})
