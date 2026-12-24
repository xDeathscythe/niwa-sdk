// Writes sanity/export.json: languages and queries for servers that are not written in JavaScript.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { defaultLanguage, languages } from '../sanity/languages.ts'
import { apiVersion } from '../sanity/project.ts'
import * as queries from '../sanity/queries.ts'

const file = 'sanity/export.json'
/** How the language writes numbers. Few libraries outside JavaScript know all of this. */
function numbersOf(id) {
  const format = new Intl.NumberFormat(id)
  const between = format
    .formatRangeToParts(1, 2)
    .filter(({ type, source }) => type === 'literal' && source === 'shared')
  return {
    // "–" in "10–20".
    range: between.map(({ value }) => value).join(''),
    digits: Array.from({ length: 10 }, (_, digit) => format.format(digit)).join(''),
    // English writes 1,500 and 15,000. Italian writes 1500 and 15.000.
    groupFrom: format.formatToParts(1000).some(({ type }) => type === 'group') ? 1000 : 10000,
  }
}

const text = `${JSON.stringify(
  {
    note: 'Made by scripts/export.mjs. Change the TypeScript files in this folder instead.',
    apiVersion,
    defaultLanguage,
    languages: languages.map((language) => ({ ...language, ...numbersOf(language.id) })),
    queries: {
      page: queries.pageQuery,
      site: queries.siteQuery,
      inventory: queries.inventoryQuery,
      redirects: queries.redirectsQuery,
    },
  },
  null,
  2,
)}\n`
// `npm run dev` starts the server again when this file changes, so an equal one is not written.
if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text)
