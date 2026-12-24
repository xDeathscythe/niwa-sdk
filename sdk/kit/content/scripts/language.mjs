// Adds or removes a language of the site.
//   npm run language -- add fr
//   npm run language -- remove it
import { copyFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { homePath, languages } from '../sanity/languages.ts'
import { main, readEnv, run } from './tool.mjs'

const list = 'sanity/languages.ts'
const index = 'src/i18n/index.ts'
const usage = 'npm run language -- add fr\nnpm run language -- remove it'

const change = (file, edit) => {
  const before = readFileSync(file, 'utf8')
  const after = edit(before)
  if (after === before) throw Error(`${file} has an unexpected form. Change it by hand.`)
  writeFileSync(file, after)
}

/** Documents in one language, when a Sanity project is connected. */
function inSanity(filter) {
  const { SANITY_PROJECT_ID: project, SANITY_DATASET: dataset = 'production' } = readEnv()
  if (!project) return []
  const query = ['documents', 'query', `*[${filter}]{_id, path}`, '--project', project, '--dataset', dataset]
  return JSON.parse(run('sanity', query, { capture: true }).output || '[]')
}

function add(id) {
  const [canonical] = Intl.getCanonicalLocales(id)
  if (languages.some((language) => language.id === id)) throw Error(`The site already has ${id}`)
  const taken = inSanity(`string::startsWith(path, "/${id}/") || path == "/${id}"`)
  if (taken.length) throw Error(`Pages already use the address /${id}: ${taken.map((page) => page.path).join(', ')}`)
  const { language, region } = new Intl.Locale(canonical).maximize()
  const title = new Intl.DisplayNames([canonical], { type: 'language' }).of(canonical) ?? id
  const name = title.charAt(0).toLocaleUpperCase(canonical) + title.slice(1)
  const variable = id.replaceAll('-', '_')
  change(list, (text) =>
    text.replace(/^(export const languages: Language\[\] = \[\n(?: {2}.*\n)*)(\])/m, (_, rows, end) => {
      const row = `  { id: '${id}', title: ${JSON.stringify(name).replace(/^"|"$/g, "'")}, locale: '${language}_${region}', draft: true },\n`
      return rows + row + end
    }),
  )
  // The text is English until somebody translates this file.
  copyFileSync('src/i18n/en.json', `src/i18n/${id}.json`)
  // Only the TypeScript platforms have this file. The others read the folder.
  if (existsSync(index))
    change(index, (text) =>
      text
        .replace(
          /((?:^import .*\n)+)/m,
          (imports) => `${imports}import ${variable} from './${id}.json' with { type: 'json' }\n`,
        )
        .replace(
          /(const dictionaries: Record<string, typeof en> = \{ ?)([^}]*?)( ?\})/,
          (_, start, names, end) =>
            `${start}${names.replace(/,\s*$/, '')}, ${variable === id ? id : `'${id}': ${variable}`}${end}`,
        ),
    )
  console.log(`Added ${name}. Next:
1. Translate src/i18n/${id}.json.
2. Start the site, open Translations in the Studio and translate the pages. The homepage is ${homePath(id)}.
3. Publish the drafts, then remove "draft: true" from ${list}. From then on the site links to the language.`)
}

function remove(id) {
  if (!languages.some((language) => language.id === id)) throw Error(`The site has no ${id}`)
  if (languages[0].id === id)
    throw Error('The first language is the default one. Move another to the first place before you remove it.')
  const pages = inSanity(`language == "${id}" && defined(path)`)
  change(list, (text) => text.replace(new RegExp(`^ {2}\\{ id: '${id}',.*\\n`, 'm'), ''))
  const variable = id.replaceAll('-', '_')
  if (existsSync(index))
    change(index, (text) =>
      text
        .replace(new RegExp(`^import ${variable} from '\\./${id}\\.json'.*\\n`, 'm'), '')
        .replace(new RegExp(`,\\s*(?:'${id}': )?${variable}(?=\\s*[,}])`), ''),
    )
  if (existsSync(`src/i18n/${id}.json`)) unlinkSync(`src/i18n/${id}.json`)
  console.log(`Removed ${id}. Its documents stay in Sanity, and the site no longer shows them.`)
  if (pages.length)
    console.log(
      `Search engines still know these addresses. Add redirects in the Studio:\n${pages.map((page) => `  ${page.path}`).join('\n')}`,
    )
}

main(async () => {
  const [action, id] = process.argv.slice(2)
  if (!['add', 'remove'].includes(action) || !/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(id ?? '')) throw Error(usage)
  ;({ add, remove })[action](id)
  // The new import has to stand in alphabetical order, or the check of the project fails.
  const files = [list, index].filter(existsSync)
  run('@biomejs/biome', ['check', '--write', ...files], { capture: true, allowFailure: true })
})
