import { createFileRoute } from '@tanstack/react-router'
import { defaultLanguage, languageIds } from '../../../sanity/languages.ts'
import { feed } from '../../server/files.ts'

export const Route = createFileRoute('/{-$language}/feed.xml')({
  server: {
    handlers: {
      GET: ({ params: { language = defaultLanguage } }) =>
        languageIds.includes(language) ? feed(language) : new Response('Not found', { status: 404 }),
    },
  },
})
