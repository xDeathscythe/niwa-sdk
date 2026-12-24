// Field factories. Every schema uses these, so a field with one purpose has one name everywhere.
// The Markdown output and the AI translation rely on the names: see copy.ts.
import { defineArrayMember, defineField } from '@sanity/types'
import { homePath, languages } from './languages.ts'

type Options = { title?: string; description?: string; required?: boolean; group?: string; max?: number }

export const heading = ({ required = true, max = 120, ...rest }: Options = {}) =>
  defineField({
    name: 'heading',
    type: 'string',
    ...rest,
    validation: (rule) => (required ? rule.required().max(max) : rule.max(max)),
  })

export const text = ({ required = false, max = 600, ...rest }: Options = {}) =>
  defineField({
    name: 'text',
    type: 'text',
    rows: 3,
    ...rest,
    validation: (rule) => (required ? rule.required().max(max) : rule.max(max)),
  })

/** One line of copy with its own name, for example `label` or `question`. */
export const line = (name: string, { required = true, max = 120, ...rest }: Options = {}) =>
  defineField({
    name,
    type: 'string',
    ...rest,
    validation: (rule) => (required ? rule.required().max(max) : rule.max(max)),
  })

export const body = ({ required = true, ...rest }: Options = {}) =>
  defineField({
    name: 'body',
    type: 'richText',
    ...rest,
    validation: (rule) => (required ? rule.required() : rule),
  })

export const media = ({ required = false, ...rest }: Options = {}) =>
  defineField({
    name: 'media',
    type: 'media',
    ...rest,
    validation: (rule) => (required ? rule.required() : rule),
  })

export const picture = (name = 'image', { required = false, ...rest }: Options = {}) =>
  defineField({
    name,
    type: 'picture',
    ...rest,
    validation: (rule) => (required ? rule.required().assetRequired() : rule),
  })

export const links = ({ max = 2, ...rest }: Options = {}) =>
  defineField({
    name: 'links',
    type: 'array',
    of: [defineArrayMember({ type: 'link' })],
    ...rest,
    validation: (rule) => rule.max(max),
  })

/** A fixed set of options. The value is a setting and is never translated. */
export const choice = (name: string, options: string[], { title, description }: Options = {}) =>
  defineField({
    name,
    title,
    description,
    type: 'string',
    initialValue: options[0],
    options: { list: options, layout: 'radio', direction: 'horizontal' },
    validation: (rule) => rule.required(),
  })

/** One value per language inside a document that all languages share. */
export const perLanguage = (name: string, type: 'string' | 'text' = 'string') =>
  defineField({
    name,
    type: 'object',
    options: { columns: 1 },
    fields: languages.map((language, index) =>
      defineField({
        name: language.id,
        title: language.title,
        type,
        validation: (rule) => (index === 0 ? rule.required() : rule),
      }),
    ),
  })

export const languageField = defineField({
  name: 'language',
  type: 'string',
  readOnly: true,
  hidden: languages.length === 1,
  options: { list: languages.map(({ id, title }) => ({ value: id, title })) },
  initialValue: languages[0].id,
  validation: (rule) => rule.required(),
})

// Letters of any script, digits and hyphens. Capital letters would give one page two addresses.
const segment = /^[\p{Ll}\p{Lo}\p{M}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{M}\p{N}]+)*$/u
// Addresses that a platform or the files in public use.
const reserved = ['studio', 'api', 'assets', 'seed', '_next', '_astro', '_nuxt', '_app', '_vercel']

/** Returns a message for an address that cannot work, or true. */
export function checkPath(path: string | undefined, language: string) {
  if (!path) return 'Every page needs an address'
  const home = homePath(language)
  if (path === home) return 'This address belongs to the homepage'
  if (home !== '/' && !path.startsWith(`${home}/`)) return `Start the address with ${home}/`
  const parts = path.slice(1 + (home === '/' ? 0 : home.length)).split('/')
  if (!path.startsWith('/') || !parts.every((part) => segment.test(part)))
    return 'Use small letters, digits and hyphens between slashes, for example /about/team'
  if (home === '/' && languages.some(({ id }) => id === parts[0]))
    return `/${parts[0]} is the prefix of another language`
  if (reserved.includes(parts[0])) return `/${parts[0]} is used by the site itself`
  return true
}

export const pathField = defineField({
  name: 'path',
  title: 'Address',
  type: 'string',
  description: 'The full address after the domain, for example /about or /it/informazioni.',
  validation: (rule) =>
    rule.required().custom(async (path, context) => {
      const document = context.document as { _id: string; language?: string }
      const checked = checkPath(path, document.language ?? languages[0].id)
      if (checked !== true) return checked
      const id = document._id.replace(/^drafts\./, '')
      const taken = await context
        .getClient({ apiVersion: '2026-12-01' })
        .fetch('count(*[path == $path && !(_id in [$id, "drafts." + $id])])', { path, id })
      return taken ? 'Another page already has this address' : true
    }),
})

export const seoField = defineField({ name: 'seo', title: 'Search and sharing', type: 'seo', group: 'seo' })
