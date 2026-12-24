// Shared object types: link, picture, media, rich text and search settings.
import { defineArrayMember, defineField, defineType } from '@sanity/types'
import { body, choice, heading, line, picture, text } from './fields.ts'
import { routableTypes } from './roles.ts'

const linkKinds = ['page', 'url', 'email', 'phone', 'file']
type LinkValue = { kind?: string; page?: unknown; url?: string; email?: string; phone?: string; file?: unknown }

const onlyFor = (kind: string) => ({
  hidden: ({ parent }: { parent?: LinkValue }) => parent?.kind !== kind,
})
const linkFields = [
  choice('kind', linkKinds, { title: 'Goes to' }),
  defineField({
    name: 'page',
    type: 'reference',
    description: 'Follows the page when its address changes and opens the translation on a translated page.',
    to: routableTypes.map((type) => ({ type })),
    ...onlyFor('page'),
  }),
  defineField({
    name: 'anchor',
    title: 'Section on that page',
    type: 'string',
    description: 'The anchor of a section, without the # sign.',
    ...onlyFor('page'),
  }),
  defineField({
    name: 'url',
    title: 'Address',
    type: 'url',
    validation: (rule) => rule.uri({ scheme: ['https', 'http'] }),
    ...onlyFor('url'),
  }),
  defineField({ name: 'email', type: 'email', ...onlyFor('email') }),
  defineField({ name: 'phone', type: 'string', ...onlyFor('phone') }),
  defineField({ name: 'file', type: 'file', ...onlyFor('file') }),
  defineField({ name: 'newTab', title: 'Open in a new tab', type: 'boolean', initialValue: false }),
]

export function checkLink(value: LinkValue | undefined) {
  if (!value) return true
  return value[(value.kind ?? 'page') as keyof LinkValue] ? true : 'Choose where the link goes'
}

const link = defineType({
  name: 'link',
  type: 'object',
  fields: [line('label', { max: 60 }), ...linkFields],
  validation: (rule) => rule.custom((value) => checkLink(value as LinkValue)),
  preview: { select: { title: 'label', subtitle: 'kind' } },
})

const pictureType = defineType({
  name: 'picture',
  title: 'Image',
  type: 'image',
  // The AI Assist button writes the description from the image itself.
  options: { hotspot: true, aiAssist: { imageDescriptionField: 'alt' } } as object,
  fields: [
    defineField({
      name: 'alt',
      title: 'Description for people who cannot see it',
      type: 'string',
      hidden: ({ parent }) => parent?.decorative === true,
      validation: (rule) =>
        rule.custom((alt, { parent }) => {
          const image = parent as { asset?: unknown; decorative?: boolean } | undefined
          return !image?.asset || image.decorative || alt ? true : 'Describe the image or mark it as decorative'
        }),
    }),
    defineField({ name: 'decorative', title: 'Only decoration', type: 'boolean', initialValue: false }),
  ],
})

const mediaKinds = [
  'image',
  // kit:mux
  'mux',
  // /kit:mux
  // kit:rive
  'rive',
  // /kit:rive
  // kit:lottie
  'lottie',
  // /kit:lottie
]
const isMotion = (kind?: string) => kind === 'rive' || kind === 'lottie'

const media = defineType({
  name: 'media',
  type: 'object',
  fields: [
    choice('kind', mediaKinds),
    picture('image', { description: 'For video and animation this is the still image shown first.' }),
    // kit:mux
    defineField({
      name: 'mux',
      title: 'Video',
      type: 'mux.video',
      hidden: ({ parent }) => parent?.kind !== 'mux',
    }),
    // /kit:mux
    defineField({
      name: 'animation',
      type: 'file',
      options: { accept: '.riv,.json' },
      hidden: ({ parent }) => !isMotion(parent?.kind),
    }),
    // The page reserves this space before the file arrives, so nothing moves.
    ...(['width', 'height'] as const).map((name) =>
      defineField({
        name,
        type: 'number',
        initialValue: name === 'width' ? 1600 : 900,
        hidden: ({ parent }) => !isMotion(parent?.kind),
        validation: (rule) => rule.positive().integer(),
      }),
    ),
    defineField({
      name: 'loop',
      title: 'Play silently in a loop',
      type: 'boolean',
      initialValue: false,
      hidden: ({ parent }) => parent?.kind === 'image',
    }),
  ],
  validation: (rule) =>
    rule.custom((value) => {
      const item = value as {
        kind?: string
        image?: { asset?: unknown }
        mux?: { asset?: unknown }
        animation?: { asset?: unknown }
      }
      if (!item?.kind || item.kind === 'image') return true
      if (item.kind === 'mux') return item.mux?.asset ? true : 'Add the video'
      return item.animation?.asset ? true : 'Add the animation file'
    }),
  preview: { select: { title: 'kind', media: 'image' } },
})

const richText = defineType({
  name: 'richText',
  title: 'Text',
  type: 'array',
  of: [
    defineArrayMember({
      type: 'block',
      // The page title is the only H1.
      styles: [
        { title: 'Text', value: 'normal' },
        { title: 'Heading 2', value: 'h2' },
        { title: 'Heading 3', value: 'h3' },
        { title: 'Quote', value: 'blockquote' },
      ],
      marks: {
        decorators: [
          { title: 'Bold', value: 'strong' },
          { title: 'Italic', value: 'em' },
          { title: 'Code', value: 'code' },
        ],
        annotations: [
          defineArrayMember({
            name: 'textLink',
            title: 'Link',
            type: 'object',
            fields: linkFields,
            validation: (rule) => rule.custom((value) => checkLink(value as LinkValue)),
          }),
        ],
      },
    }),
    defineArrayMember({ type: 'media' }),
  ],
})

const seo = defineType({
  name: 'seo',
  type: 'object',
  options: { collapsible: false },
  fields: [
    line('metaTitle', { required: false, max: 70, description: 'The page title is used when this is empty.' }),
    defineField({
      name: 'metaDescription',
      type: 'text',
      rows: 3,
      validation: (rule) => rule.max(170).warning('Search results cut longer descriptions'),
    }),
    picture('shareImage', { description: 'Cropped to 1200 by 630 around the hotspot.' }),
    defineField({ name: 'noIndex', title: 'Hide from search engines', type: 'boolean', initialValue: false }),
  ],
})

/** A card, a feature or a similar repeated item. */
const card = defineType({
  name: 'card',
  type: 'object',
  fields: [heading({ max: 80 }), text({ max: 300 }), picture(), defineField({ name: 'link', type: 'link' })],
  preview: { select: { title: 'heading', subtitle: 'text', media: 'image' } },
})
const quote = defineType({
  name: 'quote',
  type: 'object',
  fields: [
    defineField({ name: 'quote', type: 'text', rows: 3, validation: (rule) => rule.required().max(400) }),
    defineField({ name: 'person', type: 'string', validation: (rule) => rule.required() }),
    line('position', { required: false }),
    picture(),
  ],
  preview: { select: { title: 'person', subtitle: 'quote', media: 'image' } },
})
const stat = defineType({
  name: 'stat',
  type: 'object',
  fields: [
    defineField({ name: 'value', type: 'string', validation: (rule) => rule.required().max(16) }),
    line('label', { max: 80 }),
  ],
  preview: { select: { title: 'value', subtitle: 'label' } },
})
const question = defineType({
  name: 'question',
  type: 'object',
  fields: [line('question', { max: 200 }), body({ title: 'Answer' })],
  preview: { select: { title: 'question' } },
})

export const objects = [link, pictureType, media, richText, seo, card, quote, stat, question]
