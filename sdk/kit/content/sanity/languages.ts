// The first language is the default one and has no prefix in the address.
// With one language left, prefixes, hreflang and the language switcher disappear.
// Change this list with `npm run language -- add fr` and `npm run language -- remove it`.
export const languages: Language[] = [
  // One line for each language.
  { id: 'en', title: 'English', locale: 'en_US' },
  { id: 'it', title: 'Italiano', locale: 'it_IT' },
]

/** With `draft` a language can be edited and previewed, but nothing on the site leads to it yet. */
export type Language = { id: string; title: string; locale: string; draft?: boolean }
/** The languages that visitors and search engines find. */
export const publicLanguages = languages.filter((language) => !language.draft)

export const defaultLanguage = languages[0].id
export const languageIds = languages.map((language) => language.id)

export const homePath = (language: string) => (language === defaultLanguage ? '/' : `/${language}`)

/** The language of a public address. */
export function languageOf(path: string) {
  const first = path.split('/')[1]
  return languageIds.find((id) => id === first) ?? defaultLanguage
}

// A translation keeps the ID of its source and adds the language: `about` and `about__it`.
// A dot would make the document private in Sanity.
export const baseId = (id: string) => id.replace(/^drafts\./, '').split('__')[0]
export const translationId = (id: string, language: string) => `${baseId(id)}__${language}`

/** The ID of a singleton in one language. */
export const singletonId = (type: string, language: string) =>
  language === defaultLanguage ? type : `${type}__${language}`
