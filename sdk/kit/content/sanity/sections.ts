// The page builder. A section is its fields and its query, side by side.
// Its component has the same name in src/components/sections. `npm test` checks that both exist.
import { defineArrayMember, defineField, defineType } from '@sanity/types'
import { body, choice, heading, line, links, media, text } from './fields.ts'
import { linkQuery, mediaQuery, pictureQuery, richTextQuery } from './fragments.ts'

type Field = ReturnType<typeof defineField>

const items = (type: string, min: number, max: number) =>
  defineField({
    name: 'items',
    type: 'array',
    of: [defineArrayMember({ type })],
    validation: (rule) => rule.required().min(min).max(max),
  })

const definitions: Record<string, { title: string; fields: Field[]; query: string }> = {
  hero: {
    title: 'Opening',
    fields: [heading(), text({ max: 300 }), links(), media(), choice('layout', ['split', 'cover', 'text'])],
    query: `heading, text, layout, links[]${linkQuery}, media${mediaQuery}`,
  },
  richTextSection: {
    title: 'Text',
    fields: [heading({ required: false }), body()],
    query: `heading, body${richTextQuery}`,
  },
  mediaText: {
    title: 'Image or video beside text',
    fields: [heading(), body(), links(), media({ required: true }), choice('side', ['right', 'left'])],
    query: `heading, side, body${richTextQuery}, links[]${linkQuery}, media${mediaQuery}`,
  },
  mediaSection: {
    title: 'Large image or video',
    fields: [
      media({ required: true }),
      line('caption', { required: false, max: 200 }),
      choice('width', ['wide', 'full']),
    ],
    query: `caption, width, media${mediaQuery}`,
  },
  gallery: {
    title: 'Gallery',
    fields: [heading({ required: false }), items('picture', 2, 24)],
    query: `heading, items[]${pictureQuery}`,
  },
  cards: {
    title: 'Cards',
    fields: [heading(), text(), items('card', 2, 12)],
    query: `heading, text, items[]{_key, heading, text, image${pictureQuery}, link${linkQuery}}`,
  },
  quotes: {
    title: 'What customers say',
    fields: [heading({ required: false }), items('quote', 1, 9)],
    query: `heading, items[]{_key, quote, person, position, image${pictureQuery}}`,
  },
  logos: {
    title: 'Logos',
    fields: [heading({ required: false }), items('picture', 2, 24)],
    query: `heading, items[]${pictureQuery}`,
  },
  stats: {
    title: 'Numbers',
    fields: [heading({ required: false }), items('stat', 2, 6)],
    query: 'heading, items[]{_key, value, label}',
  },
  questions: {
    title: 'Questions and answers',
    fields: [heading(), items('question', 1, 30)],
    query: `heading, items[]{_key, question, body${richTextQuery}}`,
  },
  callToAction: {
    title: 'Invitation',
    fields: [heading(), text({ max: 300 }), links()],
    query: `heading, text, links[]${linkQuery}`,
  },
  contact: {
    title: 'Contact form',
    fields: [heading(), text()],
    query: 'heading, text',
  },
  // kit:blog
  latestArticles: {
    title: 'Latest articles',
    fields: [
      heading(),
      defineField({ name: 'category', type: 'reference', to: [{ type: 'category' }] }),
      defineField({
        name: 'count',
        type: 'number',
        initialValue: 3,
        validation: (rule) => rule.required().integer().min(1).max(12),
      }),
    ],
    // GROQ needs a constant slice, so the section cuts the list to `count`.
    query: `heading, count, "articles": *[_type == "article" && language == $language && publishedAt <= now()
      && (!defined(^.category) || category._ref == ^.category._ref)] | order(publishedAt desc)[0...12]{
      _id, title, path, excerpt, publishedAt, cover${pictureQuery}}`,
  },
  // /kit:blog
  // kit:niwa
  offers: {
    title: 'Products or services from Niwa',
    fields: [
      heading(),
      text(),
      defineField({
        name: 'count',
        type: 'number',
        initialValue: 6,
        validation: (rule) => rule.required().integer().min(1).max(24),
      }),
    ],
    query: 'heading, text, count',
  },
  // /kit:niwa
}

const anchor = defineField({
  name: 'anchor',
  description: 'Lets links open the page at this section, for example prices.',
  type: 'string',
  validation: (rule) => rule.regex(/^[a-z][a-z0-9-]*$/, { name: 'small letters, digits and hyphens' }),
})

export const sectionTypes = Object.keys(definitions)

export const sectionSchemas = sectionTypes.map((name) =>
  defineType({
    name,
    title: definitions[name].title,
    type: 'object',
    fields: [...definitions[name].fields, anchor],
    preview: {
      select: { heading: 'heading' },
      prepare: ({ heading: label }) => ({ title: label || definitions[name].title, subtitle: definitions[name].title }),
    },
  }),
)

export const sectionsQuery = `{_key, _type, anchor, ${sectionTypes
  .map((name) => `_type == "${name}" => {${definitions[name].query}}`)
  .join(', ')}}`

/** Rules an editor cannot break: one opening at the top, one contact form, no repeated anchor. */
export function checkSections(sections: { _type: string; _key: string; anchor?: string }[] | undefined) {
  if (!sections) return true
  const at = (type: string) => sections.filter((section) => section._type === type)
  if (at('hero').length > 1) return { message: 'A page has one opening section', path: [{ _key: at('hero')[1]._key }] }
  if (at('hero').length && sections[0]._type !== 'hero')
    return { message: 'Move the opening section to the top', path: [{ _key: at('hero')[0]._key }] }
  if (at('contact').length > 1)
    return { message: 'One contact form is enough', path: [{ _key: at('contact')[1]._key }] }
  const anchors = new Set<string>()
  for (const section of sections) {
    if (!section.anchor) continue
    if (anchors.has(section.anchor))
      return { message: 'Two sections share this anchor', path: [{ _key: section._key }] }
    anchors.add(section.anchor)
  }
  return true
}
