// Every page of the seed content goes through the real queries, Markdown and structured data.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { queryDemo, readSeed } from '../sanity/demo.ts'
import { defaultLanguage, homePath, languageIds, languageOf, publicLanguages } from '../sanity/languages.ts'
import { inventoryQuery, pageQuery, siteQuery } from '../sanity/queries.ts'
import type { InventoryItem, Page, Site } from '../sanity/types.ts'
import { words } from '../src/i18n/index.ts'
import { linkHref } from '../src/server/links.ts'
import { pageMarkdown, richText } from '../src/server/markdown.ts'
import { alternates, jsonForScript, pageSeo, structuredData } from '../src/server/seo.ts'

const inventory = await queryDemo<InventoryItem[]>(inventoryQuery, {
  languages: languageIds,
  language: defaultLanguage,
})
const page = (path: string) => queryDemo<Page>(pageQuery, { path, language: languageOf(path), preview: false })
const site = (language: string) => queryDemo<Site>(siteQuery, { language })

test('every public language has a homepage, and every language its own words', async () => {
  for (const { id } of publicLanguages)
    assert.ok(
      inventory.some((item) => item.path === homePath(id)),
      `no homepage in ${id}`,
    )
  for (const language of languageIds) {
    assert.ok((await site(language)).name)
    assert.deepEqual(Object.keys(words(language)), Object.keys(words(defaultLanguage)))
  }
})

test('every page has a title, a description, Markdown and structured data', async () => {
  for (const { path } of inventory) {
    const found = await page(path)
    const about = await site(found.language)
    const seo = pageSeo(found, about)
    assert.ok(seo.title && seo.description, path)
    assert.equal(seo.canonical.endsWith('/'), false)
    const text = pageMarkdown(found, about)
    assert.ok(text.startsWith(`# ${found.title}`), path)
    assert.doesNotMatch(text, /undefined|null|\[object/, path)
    assert.ok(JSON.parse(jsonForScript(structuredData(found, about)))['@graph'].length >= 3)
  }
})

test('every link leads to a page in the same language', async () => {
  const paths = new Set(inventory.map((item) => item.path))
  for (const { path, language } of inventory) {
    const visit = (value: unknown): void => {
      if (!value || typeof value !== 'object') return
      const link = value as { kind?: string; _type?: string }
      if (link.kind === 'page') {
        const href = linkHref(value as never)
        assert.ok(href, `${path} has a link without a page`)
        assert.ok(paths.has(href.split('#')[0]), `${path} links to ${href}`)
        assert.equal(languageOf(href), language, `${path} links to another language: ${href}`)
      }
      Object.values(value).forEach(visit)
    }
    const found = await page(path)
    visit([found.sections, found.body])
  }
})

test('languages point at each other, and one language alone at nothing', () => {
  const [first, second] = publicLanguages
  if (second) {
    const list = alternates([
      { language: first.id, path: '/about' },
      { language: second.id, path: `${homePath(second.id)}/x` },
      { language: 'not-public', path: '/not-public' },
    ])
    assert.deepEqual(
      list.map((item) => item.language),
      [first.id, second.id, 'x-default'],
    )
  }
  assert.deepEqual(alternates([{ language: 'en', path: '/about' }]), [])
})

test('content cannot leave its place in Markdown or in a script', () => {
  const block = (text: string, marks: string[] = []) =>
    [
      {
        _type: 'block',
        _key: 'a',
        style: 'normal',
        markDefs: [],
        children: [{ _type: 'span', _key: 'b', text, marks }],
      },
    ] as never
  assert.equal(richText(block('[x](javascript:1) <b>')), '\\[x\\](javascript:1) \\<b\\>')
  assert.equal(richText(block(' bold ', ['strong'])), ' **bold** ')
  assert.doesNotMatch(jsonForScript({ a: '</script><script>' }), /<\/script/)
  assert.equal(linkHref({ kind: 'url', url: 'javascript:alert(1)' }), null)
})

test('no two seed documents share an ID or an address', () => {
  const seed = readSeed().filter((doc) => doc._type !== 'sanity.imageAsset')
  assert.equal(new Set(seed.map((doc) => doc._id)).size, seed.length)
  assert.equal(new Set(inventory.map((item) => item.path)).size, inventory.length)
})
