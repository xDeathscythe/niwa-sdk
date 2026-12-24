// Messages from the contact form. Their IDs start with "submission.", and Sanity shows a document
// with a dot in its ID only to signed-in members and tokens, also in a public dataset.
import { defineField, defineType } from '@sanity/types'

export const submission = defineType({
  name: 'submission',
  title: 'Message',
  type: 'document',
  readOnly: true,
  fields: ['name', 'email', 'message', 'page', 'language'].map((name) =>
    defineField({ name, type: name === 'message' ? 'text' : 'string' }),
  ),
  preview: { select: { title: 'name', subtitle: 'message' } },
})
