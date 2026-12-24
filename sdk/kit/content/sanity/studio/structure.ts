// The Studio menu: one folder per language, then what all languages share, then settings.
import type { StructureBuilder, StructureResolver } from 'sanity/structure'
import { type Language, languages, singletonId } from '../languages.ts'
import { apiVersion } from '../project.ts'
import { roles } from '../roles.ts'

const names = (kind: string) => Object.keys(roles).filter((name) => roles[name].kind === kind)

const contentOf = (S: StructureBuilder, language: Language) => [
  ...names('one').map((type) => {
    const id = singletonId(type, language.id)
    return S.listItem()
      .id(id)
      .title(roles[type].title)
      .child(
        S.document()
          .schemaType(type)
          .documentId(id)
          .title(roles[type].title)
          .initialValueTemplate(`${type}-in-language`, { language: language.id }),
      )
  }),
  S.divider(),
  ...names('page').map((type) =>
    S.listItem()
      .id(`${type}-${language.id}`)
      .title(roles[type].title)
      .child(
        S.documentTypeList(type)
          .title(`${roles[type].title}: ${language.title}`)
          .apiVersion(apiVersion)
          .filter('_type == $type && coalesce(language, $first) == $language')
          .params({ type, language: language.id, first: languages[0].id })
          .initialValueTemplates([S.initialValueTemplateItem(`${type}-in-language`, { language: language.id })]),
      ),
  ),
]

export const structure: StructureResolver = (S) =>
  S.list()
    .title('Content')
    .items([
      ...(languages.length === 1
        ? contentOf(S, languages[0])
        : languages.map((language) =>
            S.listItem()
              .id(`language-${language.id}`)
              .title(language.title)
              .child(S.list().title(language.title).items(contentOf(S, language))),
          )),
      S.divider(),
      ...names('shared').map((type) => S.documentTypeListItem(type).title(roles[type].title)),
      S.divider(),
      S.documentTypeListItem('redirect').title(roles.redirect.title),
      // kit:translate
      S.listItem()
        .id('translationSettings')
        .title(roles.translationSettings.title)
        .child(S.document().schemaType('translationSettings').documentId('translationSettings')),
      // /kit:translate
      S.listItem()
        .id('messages')
        .title('Messages from the contact form')
        .child(
          S.documentTypeList('submission')
            .title('Messages')
            .defaultOrdering([{ field: '_createdAt', direction: 'desc' }]),
        ),
    ])
