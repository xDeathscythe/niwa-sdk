// The Studio. Everything this folder imports is inside it or an npm package, so it can move to
// another project as it is.
import { assist } from '@sanity/assist'
import { visionTool } from '@sanity/vision'
import { defineConfig } from 'sanity'
import { defineDocuments, defineLocations, presentationTool } from 'sanity/presentation'
import { structureTool } from 'sanity/structure'
// kit:mux
import { muxInput } from 'sanity-plugin-mux-input'
// /kit:mux
import { homePath } from './languages.ts'
import { dataset, projectId, studioPath } from './project.ts'
import { roles, routableTypes, singletonTypes, translatedTypes } from './roles.ts'
import { schemaTypes } from './schema.ts'
import { DraftLlmsAction } from './studio/llms-action.tsx'
import { structure } from './studio/structure.ts'
// kit:translate
import { TranslateAction } from './studio/translate-action.tsx'
import { TranslateTool } from './studio/translate-tool.tsx'

// /kit:translate

const locked = [...singletonTypes, 'translationSettings', 'submission']

export default defineConfig({
  projectId,
  dataset,
  basePath: studioPath,
  title: 'Website',
  schema: {
    types: schemaTypes,
    // New documents start from the menu, which knows the language.
    templates: (all) => [
      ...all.filter(({ schemaType }) => !translatedTypes.includes(schemaType) && !locked.includes(schemaType)),
      ...translatedTypes.map((type) => ({
        id: `${type}-in-language`,
        title: roles[type].title,
        schemaType: type,
        parameters: [{ name: 'language', type: 'string' }],
        value: ({ language }: { language: string }) => ({
          language,
          ...(type === 'home' && { path: homePath(language) }),
        }),
      })),
    ],
  },
  document: {
    // A document that exists once cannot be deleted, copied or created again.
    actions: (all, { schemaType }) => {
      const allowed = locked.includes(schemaType)
        ? all.filter(({ action }) => action && ['publish', 'discardChanges', 'restore'].includes(action))
        : all
      return [
        ...(schemaType === 'submission' ? all.filter(({ action }) => action === 'delete') : allowed),
        // kit:translate
        ...(translatedTypes.includes(schemaType) ? [TranslateAction] : []),
        // /kit:translate
        ...(schemaType === 'site' ? [DraftLlmsAction] : []),
      ]
    },
    newDocumentOptions: (all, { creationContext }) =>
      creationContext.type === 'global'
        ? all.filter(({ templateId }) => templateId in roles && !locked.includes(templateId))
        : all,
  },
  plugins: [
    structureTool({ structure }),
    presentationTool({
      previewUrl: { previewMode: { enable: '/api/draft/enable', disable: '/api/draft/disable' } },
      resolve: {
        // The preview finds the document of an address, and a document lists its address.
        mainDocuments: defineDocuments([
          {
            route: ['/', '/:path+'],
            resolve: ({ path }) => ({
              filter: `path == $path && _type in ${JSON.stringify(routableTypes)}`,
              params: { path },
            }),
          },
        ]),
        locations: Object.fromEntries(
          routableTypes.map((type) => [
            type,
            defineLocations({
              select: { title: 'title', path: 'path' },
              resolve: (doc) => (doc?.path ? { locations: [{ title: doc.title ?? doc.path, href: doc.path }] } : null),
            }),
          ]),
        ),
      },
    }),
    assist(),
    // kit:mux
    muxInput(),
    // /kit:mux
    visionTool(),
  ],
  // kit:translate
  tools: (all) => [...all, { name: 'translations', title: 'Translations', component: TranslateTool }],
  // /kit:translate
})
