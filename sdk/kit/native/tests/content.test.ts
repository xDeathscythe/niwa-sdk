// The example content against the languages and links of the site. Page logic has its tests in the
// language of the server.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { queryDemo, readSeed } from '../sanity/demo.ts'
import { defaultLanguage, homePath, languageIds, languageOf, publicLanguages } from '../sanity/languages.ts'
import { inventoryQuery, pageQuery, siteQuery } from '../sanity/queries.ts'
import type { InventoryItem, Page, Site } from '../sanity/types.ts'

const inventory = await queryDemo<InventoryItem[]>(inventoryQuery, {
  languages: languageIds,
  language: defaultLanguage,
})

test('every public language has a homepage, and every language its own words', async () => {
  const words = (id: string) => Object.keys(JSON.parse(readFileSync(`src/i18n/${id}.json`, 'utf8')))
  for (const { id } of publicLanguages)
    assert.ok(
      inventory.some((item) => item.path === homePath(id)),
      `no homepage in ${id}`,
    )
  for (const language of languageIds) {
    assert.ok((await queryDemo<Site>(siteQuery, { language })).name)
    assert.deepEqual(words(language), words(defaultLanguage))
  }
})

test('every link leads to a page in the same language', async () => {
  const paths = new Set(inventory.map((item) => item.path))
  for (const { path, language } of inventory) {
    const visit = (value: unknown): void => {
      if (!value || typeof value !== 'object') return
      const link = value as { kind?: string; path?: string }
      if (link.kind === 'page') {
        assert.ok(link.path && paths.has(link.path), `${path} links to ${link.path}`)
        assert.equal(languageOf(link.path), language, `${path} links to another language: ${link.path}`)
      }
      Object.values(value).forEach(visit)
    }
    const page = await queryDemo<Page>(pageQuery, { path, language, preview: false })
    visit([page.sections, page.body])
  }
})

test('no two seed documents share an ID or an address', () => {
  const seed = readSeed().filter((doc) => doc._type !== 'sanity.imageAsset')
  assert.equal(new Set(seed.map((doc) => doc._id)).size, seed.length)
  assert.equal(new Set(inventory.map((item) => item.path)).size, inventory.length)
})
