// Takes a feature out of the project: its files, its packages and the code between its markers.
//   npm run trim                 lists the features
//   npm run trim -- mux lottie   removes them
// Commit first. `git restore .` brings everything back.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { main, run } from './tool.mjs'

export const features = {
  blog: { about: 'articles, authors, categories and the feed' },
  mux: { about: 'video from Mux', packages: ['@mux/mux-player', 'sanity-plugin-mux-input'] },
  rive: { about: 'Rive animations', packages: ['@rive-app/canvas'] },
  lottie: { about: 'Lottie animations', packages: ['lottie-web'] },
  translate: {
    about: 'translation with AI',
    files: ['sanity/studio/translate-action.tsx', 'sanity/studio/translate-tool.tsx', 'tests/translate.test.ts'],
  },
  niwa: { about: 'the Niwa chat and catalog', files: ['.agents/skills/niwa', '.claude/skills/niwa'] },
}
// Files that only this platform has are in kit.json.
const kit = existsSync('kit.json') ? JSON.parse(readFileSync('kit.json', 'utf8')) : {}
const skipped = new Set(
  'node_modules .git .next .nuxt .output .svelte-kit .astro .venv target vendor dist build backups public .browser'.split(
    ' ',
  ),
)
export const sourceFile = /\.(?:ts|tsx|mjs|css|astro|svelte|vue|html|php|py|rs|go)$/

function* sources(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (skipped.has(entry.name)) continue
    const path = join(folder, entry.name)
    if (entry.isDirectory()) yield* sources(path)
    else if (sourceFile.test(entry.name)) yield path
  }
}

/** Removes the lines between "kit:NAME" and "/kit:NAME", markers included. */
export function cut(text, name) {
  // Comments of every language in the kit: // # /* {/* <!-- {# {{/* {{--
  const comment = '^\\s*(?://|#|\\{?/\\*|<!--|\\{#|\\{\\{-?\\s*/\\*|\\{\\{--)\\s*'
  const open = new RegExp(`${comment}kit:${name}\\b`)
  const close = new RegExp(`${comment}/kit:${name}\\b`)
  const kept = []
  let inside = false
  for (const line of text.split('\n')) {
    if (!inside && open.test(line)) inside = true
    else if (inside && close.test(line)) inside = false
    else if (!inside) kept.push(line)
  }
  if (inside) throw Error(`A kit:${name} marker has no end`)
  return kept.join('\n')
}

/** Takes documents of removed types out of the example content, with everything that points at them. */
export function cleanSeed(rows, types) {
  let docs = rows.filter((doc) => types.has(doc._type))
  const ids = new Set(docs.map((doc) => doc._id))
  const paths = new Set(docs.map((doc) => doc.path))
  docs = docs.filter((doc) => doc._type !== 'redirect' || !doc.to.startsWith('/') || paths.has(doc.to))
  const lost = (value) => value?._ref !== undefined && !ids.has(value._ref)
  const clean = (value) => {
    if (Array.isArray(value))
      return value
        .filter((item) => !(item?.page && lost(item.page)) && (!item?._type || !removed.has(item._type)))
        .map(clean)
    if (!value || typeof value !== 'object') return value
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => !lost(item) && !(item?.page && lost(item.page)))
        .map(([name, item]) => [name, clean(item)]),
    )
  }
  const removed = new Set(types.has('article') ? [] : ['latestArticles'])
  return docs.map(clean)
}

if (import.meta.main)
  main(async () => {
    const names = process.argv.slice(2)
    const unknown = names.filter((name) => !Object.hasOwn(features, name))
    if (unknown.length) throw Error(`Unknown feature: ${unknown.join(', ')}`)
    if (!names.length) {
      for (const [name, { about }] of Object.entries(features)) console.log(`${name.padEnd(11)}${about}`)
      return
    }
    const pack = JSON.parse(readFileSync('package.json', 'utf8'))
    const changed = new Set()
    for (const name of names) {
      for (const path of sources('.')) {
        if (path.endsWith('trim.mjs')) continue
        const before = readFileSync(path, 'utf8')
        const after = before.includes(`kit:${name}`) ? cut(before, name) : before
        if (after !== before) {
          writeFileSync(path, after)
          changed.add(path)
        }
      }
      for (const file of [...(features[name].files ?? []), ...(kit.trim?.[name] ?? [])])
        if (existsSync(file)) rmSync(file, { recursive: true })
      for (const item of features[name].packages ?? []) delete pack.dependencies[item]
      console.log(`Removed ${name}`)
    }
    writeFileSync('package.json', `${JSON.stringify(pack, null, 2)}\n`)
    const seed = 'sanity/seed/content.ndjson'
    if (existsSync(seed)) {
      const { roles } = await import('../sanity/roles.ts')
      const rows = readFileSync(seed, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((row) => JSON.parse(row))
      writeFileSync(
        seed,
        `${cleanSeed(rows, new Set(Object.keys(roles)))
          .map((row) => JSON.stringify(row))
          .join('\n')}\n`,
      )
    }
    // A removed feature leaves imports and names behind that nobody uses. Biome takes them out, and only
    // in the files changed here. It reads no templates of other languages, so those need no repair.
    const files = [...changed].filter((path) => /\.(?:ts|tsx|mjs|css)$/.test(path) && existsSync(path))
    if (files.length)
      run('@biomejs/biome', ['check', '--write', '--unsafe', ...files], { capture: true, allowFailure: true })
    console.log('Next: npm install && npm run check')
  })
