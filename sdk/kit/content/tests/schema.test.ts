import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { copyFields, fixedFields, ownFields } from '../sanity/copy.ts'
import { checkPath } from '../sanity/fields.ts'
import { checkLink } from '../sanity/objects.ts'
import { roles } from '../sanity/roles.ts'
import { schemaTypes } from '../sanity/schema.ts'
import { checkSections, sectionTypes } from '../sanity/sections.ts'

type Field = { name?: string; type?: string; fields?: Field[]; of?: Field[] }
const types = schemaTypes as Field[]

test('every document type has a role and every role a document type', () => {
  const documents = types
    .filter((type) => type.type === 'document' && type.name !== 'submission')
    .map((type) => type.name)
  assert.deepEqual(documents.sort(), Object.keys(roles).sort())
})

test('every section has a component and a type', () => {
  // One file with every section, or a folder with a file for each. kit.json names it.
  const place = JSON.parse(readFileSync('kit.json', 'utf8')).paths.sections as string
  const plain = (text: string) => text.toLowerCase().replaceAll(/[-_]/g, '')
  const has = statSync(place).isDirectory()
    ? (name: string) => readdirSync(place).some((file) => plain(file.split('.')[0]) === plain(name))
    : (name: string) => new RegExp(`\\b${name}\\b`).test(readFileSync(place, 'utf8'))
  const declared = readFileSync('sanity/types.ts', 'utf8')
  for (const name of sectionTypes) {
    assert.ok(has(name), `${name} has no component in ${place}`)
    assert.match(declared, new RegExp(`Base<\\s*'${name}'`), `${name} is missing in sanity/types.ts`)
  }
})

test('every text field is listed as copy or as a setting', () => {
  // These documents are never sent to the translation.
  const skipped = new Set(['submission', 'author', 'category'])
  const unknown: string[] = []
  const visit = (field: Field, place: string) => {
    const text = field.type === 'string' || field.type === 'text' || field.type === 'url' || field.type === 'email'
    if (text && field.name && ![copyFields, fixedFields, ownFields].some((list) => list.has(field.name as string)))
      unknown.push(place)
    for (const child of [...(field.fields ?? []), ...(field.of ?? [])])
      visit(child, `${place}.${child.name ?? child.type}`)
  }
  for (const type of types)
    if (!skipped.has(type.name as string))
      for (const field of type.fields ?? []) visit(field, `${type.name}.${field.name}`)
  assert.deepEqual(unknown, [], 'Add these names to copyFields or fixedFields in sanity/copy.ts')
})

test('an address keeps to its language and its form', () => {
  assert.equal(checkPath('/about/team', 'en'), true)
  assert.equal(checkPath('/über-uns', 'en'), true)
  assert.equal(checkPath('/私たち', 'en'), true)
  for (const path of [
    undefined,
    '/',
    '/About',
    '/a b',
    'about',
    '/about/',
    '//evil.example',
    '/studio/x',
    '/api',
    '/assets/x',
    '/a?b',
  ])
    assert.notEqual(checkPath(path, 'en'), true, String(path))
})

test('the page builder refuses what would break a page', () => {
  const section = (_type: string, anchor?: string) => ({ _type, _key: Math.random().toString(36), anchor })
  assert.equal(checkSections([section('hero'), section('cards', 'a'), section('contact', 'b')]), true)
  assert.notEqual(checkSections([section('cards'), section('hero')]), true)
  assert.notEqual(checkSections([section('hero'), section('hero')]), true)
  assert.notEqual(checkSections([section('contact'), section('contact')]), true)
  assert.notEqual(checkSections([section('cards', 'a'), section('stats', 'a')]), true)
})

test('a link needs the target of its kind', () => {
  assert.equal(checkLink({ kind: 'email', email: 'a@b.co' }), true)
  assert.notEqual(checkLink({ kind: 'email', url: 'https://example.com' }), true)
})
