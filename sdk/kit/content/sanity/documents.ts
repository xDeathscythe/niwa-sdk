import { defineArrayMember, defineField, defineType } from '@sanity/types'
import { body, languageField, line, pathField, perLanguage, picture, seoField } from './fields.ts'
import { defaultLanguage, homePath } from './languages.ts'
import { roles, singletonTypes } from './roles.ts'
import { checkSections, sectionTypes } from './sections.ts'

type Field = ReturnType<typeof defineField>

const title = defineField({
  name: 'title',
  type: 'string',
  group: 'content',
  validation: (rule) => rule.required().max(110),
})
const sections = defineField({
  name: 'sections',
  type: 'array',
  group: 'content',
  of: sectionTypes.map((name) => defineArrayMember({ type: name })),
  options: { insertMenu: { views: [{ name: 'list' }] } },
  validation: (rule) => rule.max(25).custom((value) => checkSections(value as { _type: string; _key: string }[])),
})
const serveMarkdown = defineField({
  name: 'serveMarkdown',
  title: 'Offer this page as Markdown to AI agents',
  type: 'boolean',
  group: 'seo',
  initialValue: true,
})

/** A document with its own address. Every page type goes through here. */
const page = (name: string, fields: Field[]) => {
  const single = singletonTypes.includes(name)
  const home = name === 'home'
  return defineType({
    name,
    title: roles[name].title,
    type: 'document',
    groups: [
      { name: 'content', default: true },
      { name: 'seo', title: 'Search and sharing' },
    ],
    fields: [
      title,
      home
        ? defineField({
            name: 'path',
            title: 'Address',
            type: 'string',
            readOnly: true,
            group: 'content',
            validation: (rule) =>
              rule.custom((path, { document }) =>
                path === homePath((document?.language as string) ?? defaultLanguage)
                  ? true
                  : 'The homepage has the address of its language',
              ),
          })
        : { ...pathField, group: 'content' },
      { ...languageField, group: 'content' },
      ...fields.map((field) => ({ group: 'content', ...field })),
      seoField,
      serveMarkdown,
      translationState,
    ],
    preview: {
      select: { title: 'title', path: 'path' },
      prepare: ({ title: label, path }: { title?: string; path?: string }) => ({
        title: label,
        subtitle: single ? undefined : path,
      }),
    },
  })
}

// Written by the translation. It tells whether the source or the translation changed since.
const translationState = defineField({
  name: 'translation',
  type: 'object',
  hidden: true,
  fields: [
    defineField({ name: 'source', type: 'string' }),
    defineField({ name: 'result', type: 'string' }),
    defineField({ name: 'at', type: 'datetime' }),
  ],
})

const site = defineType({
  name: 'site',
  title: roles.site.title,
  type: 'document',
  groups: [{ name: 'content', default: true }, { name: 'navigation' }, { name: 'agents', title: 'AI agents' }],
  fields: [
    defineField({
      name: 'name',
      title: 'Name of the business',
      type: 'string',
      group: 'content',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'metaDescription',
      title: 'What the business does',
      description: 'Used for pages without their own description.',
      type: 'text',
      rows: 3,
      group: 'content',
      validation: (rule) => rule.required().max(170),
    }),
    { ...picture('logo'), group: 'content' },
    { ...picture('shareImage', { description: 'For pages without their own image.' }), group: 'content' },
    defineField({ name: 'email', type: 'email', group: 'content' }),
    defineField({ name: 'phone', type: 'string', group: 'content' }),
    defineField({
      name: 'address',
      type: 'object',
      group: 'content',
      fields: [
        ...['street', 'postalCode', 'city'].map((name) => defineField({ name, type: 'string' })),
        defineField({
          name: 'country',
          type: 'string',
          description: 'Two capital letters, for example IT.',
          validation: (rule) => rule.regex(/^[A-Z]{2}$/, { name: 'country code' }),
        }),
      ],
    }),
    defineField({
      name: 'profiles',
      title: 'Profiles on other sites',
      type: 'array',
      of: [defineArrayMember({ type: 'url' })],
      group: 'content',
    }),
    defineField({
      name: 'headerLinks',
      type: 'array',
      of: [defineArrayMember({ type: 'link' })],
      group: 'navigation',
      validation: (rule) => rule.max(7),
    }),
    defineField({
      name: 'footerLinks',
      type: 'array',
      of: [defineArrayMember({ type: 'link' })],
      group: 'navigation',
      validation: (rule) => rule.max(20),
    }),
    { ...line('footerText', { required: false, max: 200 }), group: 'navigation' },
    { ...languageField, group: 'content' },
    defineField({
      name: 'serveLlms',
      title: 'Publish /llms.txt',
      type: 'boolean',
      initialValue: true,
      group: 'agents',
    }),
    defineField({
      name: 'llms',
      title: 'Text of /llms.txt',
      description:
        'Leave empty and the site lists every page with its description. “Draft llms.txt” in the publish menu writes a first version.',
      type: 'text',
      rows: 20,
      group: 'agents',
    }),
    translationState,
  ],
  preview: { select: { title: 'name' } },
})

// kit:blog
const author = defineType({
  name: 'author',
  type: 'document',
  fields: [
    defineField({ name: 'name', type: 'string', validation: (rule) => rule.required() }),
    perLanguage('bio', 'text'),
    picture(),
    defineField({ name: 'url', title: 'Profile page', type: 'url' }),
  ],
  preview: { select: { title: 'name', media: 'image' } },
})
const category = defineType({
  name: 'category',
  type: 'document',
  fields: [perLanguage('label')],
  preview: { select: { title: `label.${defaultLanguage}` } },
})
const articleFields = [
  defineField({ name: 'excerpt', type: 'text', rows: 3, validation: (rule) => rule.required().max(300) }),
  picture('cover', { required: true }),
  defineField({
    name: 'publishedAt',
    type: 'datetime',
    initialValue: () => new Date().toISOString(),
    validation: (rule) => rule.required(),
  }),
  defineField({ name: 'author', type: 'reference', to: [{ type: 'author' }], validation: (rule) => rule.required() }),
  defineField({ name: 'category', type: 'reference', to: [{ type: 'category' }] }),
  body(),
]
// /kit:blog

/** Compares addresses the way the site does. */
export const plainPath = (path: string) => path.replace(/(.)\/+$/, '$1')

const redirect = defineType({
  name: 'redirect',
  type: 'document',
  fields: [
    defineField({
      name: 'from',
      title: 'Old address',
      type: 'string',
      description: 'The part after the domain, for example /old-page.',
      validation: (rule) =>
        rule.required().custom(async (from, context) => {
          if (!from?.startsWith('/') || /[?#\s]/.test(from)) return 'Start with / and leave out ? and #'
          const id = context.document?._id.replace(/^drafts\./, '')
          const client = context.getClient({ apiVersion: '2026-12-01' })
          const found = await client.fetch(
            '{"page": count(*[path == $from]), "twice": count(*[_type == "redirect" && from == $from && !(_id in [$id, "drafts." + $id])])}',
            { from: plainPath(from), id },
          )
          if (found.page) return 'A page still has this address. Change the address of that page first.'
          return found.twice ? 'This address already has a redirect' : true
        }),
    }),
    defineField({
      name: 'to',
      title: 'New address',
      type: 'string',
      description: 'A path on this site, or a full address on another site.',
      validation: (rule) =>
        rule.required().custom((to, { document }) => {
          if (!to?.startsWith('/') && !to?.startsWith('https://')) return 'Start with / or https://'
          if (to.startsWith('//')) return 'Start with one slash'
          return plainPath(to) === plainPath((document?.from as string) ?? '') ? 'This would redirect to itself' : true
        }),
    }),
    defineField({
      name: 'permanent',
      description: 'Search engines move the old address to the new one. Turn off for a short campaign.',
      type: 'boolean',
      initialValue: true,
    }),
  ],
  preview: { select: { title: 'from', subtitle: 'to' } },
})

// kit:translate
const translationSettings = defineType({
  name: 'translationSettings',
  title: roles.translationSettings.title,
  type: 'document',
  fields: [
    defineField({
      name: 'protectedPhrases',
      description: 'Names and terms that stay as they are in every language.',
      type: 'array',
      of: [defineArrayMember({ type: 'string' })],
    }),
    defineField({
      name: 'perLanguage',
      title: 'Rules for each language',
      type: 'array',
      of: [
        defineArrayMember({
          name: 'languageRules',
          type: 'object',
          fields: [
            { ...languageField, readOnly: false, hidden: false, initialValue: undefined },
            defineField({ name: 'style', title: 'Style guide', type: 'text', rows: 5 }),
            defineField({
              name: 'glossary',
              description: 'One term per line, for example: booking = prenotazione',
              type: 'text',
              rows: 5,
            }),
          ],
          preview: { select: { title: 'language', subtitle: 'style' } },
        }),
      ],
    }),
    defineField({
      name: 'perRun',
      title: 'AI requests in one run',
      type: 'number',
      initialValue: 25,
      validation: (rule) => rule.required().integer().min(1).max(500),
    }),
    defineField({
      name: 'perDay',
      title: 'AI requests in one day',
      type: 'number',
      initialValue: 100,
      validation: (rule) => rule.required().integer().min(1).max(5000),
    }),
  ],
  preview: { prepare: () => ({ title: roles.translationSettings.title }) },
})
// /kit:translate

export const documents = [
  page('home', [sections]),
  page('page', [sections]),
  // kit:blog
  page('blogIndex', [defineField({ name: 'text', type: 'text', rows: 3 })]),
  page('article', articleFields),
  author,
  category,
  // /kit:blog
  page('legal', [defineField({ name: 'validFrom', type: 'date', validation: (rule) => rule.required() }), body()]),
  site,
  redirect,
  // kit:translate
  translationSettings,
  // /kit:translate
]
