import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyPrint, mergeCopy, slug, sourcePrint, translationState } from '../sanity/copy.ts'
import { readSeed } from '../sanity/demo.ts'

const source = {
  _id: 'services',
  _type: 'page',
  path: '/services',
  language: 'en',
  title: 'Services',
  sections: [
    {
      _key: 'a',
      _type: 'mediaText',
      heading: 'Site visit',
      side: 'left',
      media: { kind: 'image', image: { asset: { _ref: 'image-1' }, alt: 'Three pots' } },
      links: [{ _key: 'l', label: 'Book', kind: 'page', page: { _ref: 'contact' } }],
      body: [
        {
          _key: 'b',
          _type: 'block',
          style: 'normal',
          markDefs: [{ _key: 'm', _type: 'textLink', kind: 'page', page: { _ref: 'pond' } }],
          children: [
            { _type: 'span', _key: 's1', text: 'Read ', marks: [] },
            { _type: 'span', _key: 's2', text: 'the guide', marks: ['m'] },
          ],
        },
      ],
    },
  ],
}
type Any = ReturnType<typeof JSON.parse>
const answer = (edit: (copy: Any) => void) => {
  const copy = structuredClone(source) as Any
  copy.title = 'Servizi'
  copy.sections[0].heading = 'Sopralluogo'
  copy.sections[0].links[0].label = 'Prenota'
  copy.sections[0].media.image.alt = 'Tre vasi'
  copy.sections[0].body[0].children = [
    { _type: 'span', _key: 'x', text: 'Leggi ', marks: [] },
    { _type: 'span', _key: 'y', text: 'la guida', marks: ['m'] },
  ]
  edit(copy)
  return copy
}

test('only copy is taken from the AI', () => {
  const kept: string[] = []
  const merged = mergeCopy(
    source,
    answer((copy) => {
      copy.path = '/hacked'
      copy.sections[0].side = 'sinistra'
      copy.sections[0].media.image.asset._ref = 'image-invented'
      copy.sections[0].links[0].page._ref = 'nowhere'
      copy.sections[0].body[0].markDefs[0].page._ref = 'nowhere'
      copy.sections.push({ _key: 'new', _type: 'hero', heading: 'Invented' })
    }),
    kept,
  ) as Any
  assert.equal(merged.title, 'Servizi')
  assert.equal(merged.sections[0].links[0].label, 'Prenota')
  assert.equal(merged.sections[0].body[0].children[1].text, 'la guida')
  assert.equal(merged.path, '/services')
  assert.equal(merged.sections[0].side, 'left')
  assert.equal(merged.sections[0].media.image.asset._ref, 'image-1')
  assert.equal(merged.sections[0].links[0].page._ref, 'contact')
  assert.equal(merged.sections[0].body[0].markDefs[0].page._ref, 'pond')
  assert.equal(merged.sections.length, 1)
  assert.deepEqual(kept, [])
})

test('a paragraph that lost its link and an empty field stay in the source language', () => {
  const kept: string[] = []
  const merged = mergeCopy(
    source,
    answer((copy) => {
      copy.sections[0].body[0].children = [{ _type: 'span', _key: 'x', text: 'Leggi la guida', marks: [] }]
      copy.sections[0].heading = '  '
    }),
    kept,
  ) as Any
  assert.equal(merged.sections[0].body[0].children[1].text, 'the guide')
  assert.equal(merged.sections[0].heading, 'Site visit')
  assert.deepEqual(kept, ['sections[a].heading', 'sections[a].body[b]'])
})

test('sections are matched by key, not by position', () => {
  const two = {
    items: [
      { _key: '1', heading: 'One' },
      { _key: '2', heading: 'Two' },
    ],
  }
  const merged = mergeCopy(two, {
    items: [
      { _key: '2', heading: 'Due' },
      { _key: '1', heading: 'Uno' },
    ],
  }) as Any
  assert.deepEqual(
    merged.items.map((item: Any) => item.heading),
    ['Uno', 'Due'],
  )
})

test('the state tells who changed what', async () => {
  const merged = mergeCopy(
    source,
    answer(() => {}),
  ) as Any
  const done = { ...merged, _id: 'services__it', path: '/it/servizi', language: 'it' }
  done.translation = { source: await sourcePrint(source), result: await copyPrint(done) }
  assert.equal(await translationState(source, undefined), 'missing')
  assert.equal(await translationState(source, { ...source, language: 'it' }), 'copy')
  assert.equal(await translationState(source, done), 'current')
  assert.equal(await translationState({ ...source, title: 'Our services' }, done), 'stale')
  assert.equal(await translationState(source, { ...done, title: 'I nostri servizi' }), 'edited')
  // An edit by hand counts even when the source changed too.
  assert.equal(await translationState({ ...source, title: 'New' }, { ...done, title: 'A mano' }), 'edited')
})

test('the example translations count as written by people', async () => {
  const seed = readSeed()
  const home = seed.find((doc) => doc._id === 'home')
  const italian = seed.find((doc) => doc._id === 'home__it')
  if (home && italian) assert.equal(await translationState(home, italian), 'edited')
})

test('addresses are made from titles in any script', () => {
  assert.equal(slug('Perché scegliere noi?'), 'perche-scegliere-noi')
  assert.equal(slug('О нама'), 'о-нама')
  assert.equal(slug('私たちについて'), '私たちについて')
  assert.equal(slug('!!!'), '')
})
