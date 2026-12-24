import { createFileRoute } from '@tanstack/react-router'
import { defaultLanguage, languageIds } from '../../../sanity/languages.ts'
import { llms } from '../../server/files.ts'

export const Route = createFileRoute('/{-$language}/llms.txt')({
  server: {
    handlers: {
      GET: ({ params: { language = defaultLanguage } }) =>
        languageIds.includes(language) ? llms(language) : new Response('Not found', { status: 404 }),
    },
  },
})
