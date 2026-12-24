import { defaultLanguage } from '../../sanity/languages.ts'
import en from './en.json' with { type: 'json' }
import it from './it.json' with { type: 'json' }

/** Every language has the same keys as en.json. */
const dictionaries: Record<string, typeof en> = { en, it }

export const words = (language: string) => dictionaries[language] ?? dictionaries[defaultLanguage]

export const formatDate = (date: string, language: string) =>
  new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date))
