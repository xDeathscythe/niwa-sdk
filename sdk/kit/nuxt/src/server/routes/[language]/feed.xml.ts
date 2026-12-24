import { defineHandler, getRouterParam } from 'nuxt/server'
import { languageIds } from '../../../../sanity/languages.ts'
import { feed } from '../../files.ts'

export default defineHandler((event) => {
  const language = getRouterParam(event, 'language') ?? ''
  return languageIds.includes(language) ? feed(language) : new Response('Not found', { status: 404 })
})
