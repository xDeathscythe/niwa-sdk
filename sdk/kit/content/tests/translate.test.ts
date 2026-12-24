// The translation of whole documents, with a stand-in for the Sanity client and its AI.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SanityClient } from '@sanity/client'
import { evaluate, parse } from 'groq-js'
import { readSeed } from '../sanity/demo.ts'
import { languageIds } from '../sanity/languages.ts'
import { type Doc, readJobs, readyDrafts, reserve, translate } from '../sanity/studio/translate.ts'

type Any = ReturnType<typeof JSON.parse>
function fakeClient(docs: Any[]) {
  const asked: Any[] = []
  const inView = (perspective?: string) => {
    if (perspective !== 'drafts') return docs
    const drafts = new Map(docs.filter((doc) => doc._id.startsWith('drafts.')).map((doc) => [doc._id.slice(7), doc]))
    return [
      ...docs.filter((doc) => !doc._id.startsWith('drafts.') && !drafts.has(doc._id)),
      ...[...drafts].map(([_id, doc]) => ({ ...doc, _id })),
    ]
  }
  const patch = (id: string) => ({
    inc: ({ requests }: Any) => (docs.find((doc) => doc._id === id).requests += requests),
    dec: ({ requests }: Any) => ({ commit: async () => (docs.find((doc) => doc._id === id).requests -= requests) }),
  })
  const transaction = {
    createIfNotExists(doc: Any) {
      if (!docs.some((item) => item._id === doc._id)) docs.push(doc)
      return transaction
    },
    patch(id: string, edit: (value: Any) => void) {
      edit(patch(id))
      return transaction
    },
    commit: async () => {},
  }
  const client = {
    fetch: async (query: string, params: Any = {}, options: Any = {}) =>
      (await evaluate(parse(query, { params }), { dataset: inView(options.perspective), params })).get(),
    getDocument: async (id: string) => docs.find((doc) => doc._id === id),
    createOrReplace: async (doc: Any) => {
      const index = docs.findIndex((item) => item._id === doc._id)
      if (index < 0) docs.push(doc)
      else docs[index] = doc
    },
    transaction: () => transaction,
    patch,
    agent: {
      action: {
        translate: async (request: Any) => {
          asked.push(request)
          const translated = structuredClone(docs.find((doc) => doc._id === request.documentId))
          translated.title = `FR ${translated.title}`
          translated.path = '/invented'
          for (const section of translated.sections ?? [])
            if (section.heading) section.heading = `FR ${section.heading}`
          return translated
        },
      },
    },
  }
  return { client: client as unknown as SanityClient, asked }
}
const base = () => structuredClone(readSeed()).filter((doc) => !doc._id.includes('__')) as Any[]
const italian = { language: 'it', state: 'missing' as const }

// The examples translate into Italian, which a site can remove.
const needsItalian = { skip: !languageIds.includes('it') }

test('a translation is a draft with its own address and a record of its source', needsItalian, async () => {
  const docs = base()
  const { client, asked } = fakeClient(docs)
  docs.push({ _id: 'other', _type: 'page', path: '/it/fr-services', language: 'it' })
  const source = docs.find((doc) => doc._id === 'services') as Doc
  await translate(
    client,
    'schema',
    { source, ...italian },
    {
      protectedPhrases: ['Larch & Loam'],
      perLanguage: [{ language: 'it', style: 'Costs $5' }],
    },
  )
  assert.equal(
    docs.some((doc) => doc._id === 'services__it'),
    false,
    'nothing is published',
  )
  const draft = docs.find((doc) => doc._id === 'drafts.services__it')
  assert.equal(draft.title, 'FR Services')
  assert.equal(draft.path, '/it/fr-services-2')
  assert.equal(draft.language, 'it')
  assert.equal(asked[0].noWrite, true)
  // A $ in the style guide must not be read as a variable.
  assert.equal(asked[0].styleGuide, '$guide')
  assert.deepEqual(
    (await readyDrafts(client)).map((doc) => doc._id),
    ['drafts.services__it'],
  )
  const job = (await readJobs(client)).find((item) => item.source._id === 'services')
  assert.equal(job?.state, 'current')
  draft.sections[0].heading = 'A person wrote this'
  assert.equal((await readJobs(client)).find((item) => item.source._id === 'services')?.state, 'edited')
  assert.deepEqual(await readyDrafts(client), [])
})

test('a new translation keeps the address the page already has', needsItalian, async () => {
  const docs = base()
  const { client } = fakeClient(docs)
  const source = docs.find((doc) => doc._id === 'about') as Doc
  const existing = { _id: 'about__it', _type: 'page', path: '/it/chi-siamo', language: 'it' }
  await translate(client, 'schema', { source, ...italian, existing }, {})
  assert.equal(docs.find((doc) => doc._id === 'drafts.about__it').path, '/it/chi-siamo')
})

test('the homepage and the site document get their fixed places', needsItalian, async () => {
  const docs = base()
  const { client } = fakeClient(docs)
  for (const id of ['home', 'site'])
    await translate(client, 'schema', { source: docs.find((doc) => doc._id === id) as Doc, ...italian }, {})
  assert.equal(docs.find((doc) => doc._id === 'drafts.home__it').path, '/it')
  assert.equal(docs.find((doc) => doc._id === 'drafts.site__it').path, undefined)
})

test('the daily limit stops a run before it starts', async () => {
  const docs = base()
  const { client } = fakeClient(docs)
  await reserve(client, 60, 100)
  await assert.rejects(reserve(client, 50, 100), /daily limit/)
  await reserve(client, 40, 100)
  const usage = docs.find((doc) => doc._type === 'translationUsage')
  assert.equal(usage.requests, 100)
  assert.match(usage._id, /\./, 'the counter is private')
})
