import { defineParams } from '@sveltejs/kit/params'
import { defaultLanguage, languageIds } from '../sanity/languages.ts'

/** The languages with a prefix in the address, for /it/llms.txt and /it/feed.xml. */
export const params = defineParams({
  language: (value) => (languageIds.includes(value) && value !== defaultLanguage ? value : undefined),
})
