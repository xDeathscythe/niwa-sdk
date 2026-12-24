// Which fields hold copy. The AI translation takes only these from the model. Everything else
// (references, links, images, settings, numbers) always comes from the source document.
// `npm test` fails when a schema has a text field that is in neither list.
export const copyFields = new Set([
  'title',
  'heading',
  'text',
  'label',
  'alt',
  'caption',
  'quote',
  'position',
  'question',
  'excerpt',
  'footerText',
  'metaTitle',
  'metaDescription',
])

export const fixedFields = new Set([
  'kind',
  'anchor',
  'url',
  'email',
  'phone',
  'layout',
  'side',
  'width',
  'person',
  'value',
  'name',
  'from',
  'to',
  'street',
  'postalCode',
  'city',
  'country',
  // Settings of the translation itself.
  'style',
  'glossary',
  'source',
  'result',
])

/** Belongs to each language version alone and is never taken over from the source. */
export const ownFields = new Set(['path', 'language', 'llms', 'translation'])

type Value = unknown
type Fields = Record<string, Value>

const isObject = (value: Value): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)

type Span = { _type: string; text?: string; marks?: string[] }
type Block = Fields & { children: Span[]; markDefs?: { _key: string }[] }
const isBlock = (value: Value): value is Block =>
  isObject(value) && value._type === 'block' && Array.isArray(value.children)

const linksIn = (block: Block) => {
  const known = new Set((block.markDefs ?? []).map((mark) => mark._key))
  const used = block.children.flatMap((span) => span.marks ?? []).filter((mark) => known.has(mark))
  return [...new Set(used)].sort().join()
}

/**
 * Puts the translated copy into the source document, field by field.
 * A field or paragraph that came back empty or without its links stays in the source language,
 * and its place is added to `kept`.
 */
export function mergeCopy(source: Value, translated: Value, kept: string[] = [], place = ''): Value {
  if (Array.isArray(source)) {
    const answers = Array.isArray(translated) ? translated : []
    return source.map((item, index) => {
      const key = isObject(item) ? item._key : undefined
      const answer = key ? answers.find((other) => isObject(other) && other._key === key) : answers[index]
      return mergeCopy(item, answer, kept, `${place}[${key ?? index}]`)
    })
  }
  if (isBlock(source)) {
    if (!source.children.some((span) => span.text?.trim())) return source
    const complete =
      isBlock(translated) &&
      translated.children.every((span) => span._type === 'span' && typeof span.text === 'string') &&
      translated.children.some((span) => span.text?.trim()) &&
      linksIn({ ...translated, markDefs: source.markDefs }) === linksIn(source)
    if (complete) return { ...source, children: translated.children }
    kept.push(place)
    return source
  }
  if (!isObject(source)) return source
  const answer = isObject(translated) ? translated : {}
  return Object.fromEntries(
    Object.entries(source).map(([name, value]) => {
      const here = place ? `${place}.${name}` : name
      if (name.startsWith('_') || ownFields.has(name)) return [name, value]
      if (typeof value === 'string') {
        if (!copyFields.has(name) || !value.trim()) return [name, value]
        const next = answer[name]
        if (typeof next === 'string' && next.trim()) return [name, next]
        kept.push(here)
        return [name, value]
      }
      return [name, mergeCopy(value, answer[name], kept, here)]
    }),
  )
}

/** The document without what belongs to one language version, in a stable order. */
function shape(value: Value, onlyCopy: boolean): Value {
  if (Array.isArray(value)) return value.map((item) => shape(item, onlyCopy))
  if (isBlock(value)) return value.children.map((span) => (onlyCopy ? span.text : [span.text, span.marks]))
  if (!isObject(value)) return value
  return Object.keys(value)
    .filter((name) => !ownFields.has(name) && !(name.startsWith('_') && name !== '_type' && name !== '_ref'))
    .filter((name) => !onlyCopy || typeof value[name] === 'object' || copyFields.has(name))
    .sort()
    .map((name) => [name, shape(value[name], onlyCopy)])
}

const hash = async (value: Value) => {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest.slice(0, 12), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
/** Copy and layout of a source document. */
export const sourcePrint = (document: Fields) => hash(shape(document, false))
/** The copy alone. A changed image in a translation is not a rewritten text. */
export const copyPrint = (document: Fields) => hash(shape(document, true))

export type State = 'missing' | 'copy' | 'edited' | 'stale' | 'current'

/** How a translation relates to its source. `edited` is work of a person and is never replaced in bulk. */
export async function translationState(source: Fields, translation: Fields | null | undefined): Promise<State> {
  if (!translation) return 'missing'
  const text = await copyPrint(translation)
  if (text === (await copyPrint(source))) return 'copy'
  const record = translation.translation as { source?: string; result?: string } | undefined
  if (!record?.result || record.result !== text) return 'edited'
  return record.source === (await sourcePrint(source)) ? 'current' : 'stale'
}

/** An address segment from a title, in any script. */
export const slug = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
