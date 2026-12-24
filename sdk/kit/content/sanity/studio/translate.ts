// Translation with Sanity Agent Actions. The requests use the AI credits of your Sanity organization.
// Results are saved as drafts. A person publishes them.
import type { SanityClient } from '@sanity/client'
import { copyPrint, mergeCopy, type State, slug, sourcePrint, translationState } from '../copy.ts'
import { baseId, defaultLanguage, homePath, languages, singletonId, translationId } from '../languages.ts'
import { singletonTypes, translatedTypes } from '../roles.ts'

export type Doc = {
  _id: string
  _type: string
  language?: string
  title?: string
  name?: string
  path?: string
} & Record<string, unknown>
type Settings = {
  protectedPhrases?: string[]
  perLanguage?: { language: string; style?: string; glossary?: string }[]
  perRun?: number
  perDay?: number
}
export type Job = { source: Doc; language: string; state: State; existing?: Doc }

export const apiVersion = 'vX'
const settingsId = 'translationSettings'

export const readSettings = async (client: SanityClient): Promise<Settings & { perRun: number; perDay: number }> => {
  const saved = await client.fetch<Settings | null>('*[_id == $id][0]', { id: settingsId })
  return { ...saved, perRun: saved?.perRun ?? 25, perDay: saved?.perDay ?? 100 }
}

/** Every document of the default language with the state of each of its translations. */
export async function readJobs(client: SanityClient): Promise<Job[]> {
  // Drafts count: a translation that waits for publishing is not missing.
  const all = await client.fetch<Doc[]>('*[_type in $types]', { types: translatedTypes }, { perspective: 'drafts' })
  const byId = new Map(all.map((doc) => [baseId(doc._id) + (doc.language ?? ''), doc]))
  const sources = all.filter((doc) => (doc.language ?? defaultLanguage) === defaultLanguage)
  return Promise.all(
    sources.flatMap((source) =>
      languages.slice(1).map(async ({ id }) => {
        const existing = byId.get(baseId(source._id) + id)
        return { source, language: id, existing, state: await translationState(source, existing) }
      }),
    ),
  )
}

const usageId = () => `translationUsage.${new Date().toISOString().slice(0, 10)}`

/** Counts requests before they are sent, so two editors cannot pass the daily limit together. */
export async function reserve(client: SanityClient, count: number, perDay: number) {
  const _id = usageId()
  await client
    .transaction()
    .createIfNotExists({ _id, _type: 'translationUsage', requests: 0 })
    .patch(_id, (patch) => patch.inc({ requests: count }))
    .commit()
  const used = await client.getDocument<{ requests: number }>(_id)
  if ((used?.requests ?? 0) <= perDay) return
  await client.patch(_id).dec({ requests: count }).commit()
  throw Error(`The daily limit of ${perDay} AI requests would be passed. Change it in Translation settings.`)
}

const freePath = async (client: SanityClient, path: string, id: string) => {
  const taken = await client.fetch<string[]>(
    '*[string::startsWith(path, $path) && !(_id in [$id, "drafts." + $id])].path',
    { path, id },
    { perspective: 'raw' },
  )
  if (!taken.includes(path)) return path
  let number = 2
  while (taken.includes(`${path}-${number}`)) number++
  return `${path}-${number}`
}

/** Translates one document into one language and saves a draft. Returns the places that stayed in the source language. */
export async function translate(
  client: SanityClient,
  schemaId: string,
  { source, language, existing }: Job,
  settings: Settings,
) {
  const from = languages.find(({ id }) => id === (source.language ?? defaultLanguage)) ?? languages[0]
  const to = languages.find(({ id }) => id === language)
  if (!to) throw Error(`Unknown language ${language}`)
  const rules = settings.perLanguage?.find((item) => item.language === language)
  const styleGuide = [rules?.style, rules?.glossary && `Use these terms:\n${rules.glossary}`]
    .filter(Boolean)
    .join('\n\n')
  const published = await client.getDocument(baseId(source._id))
  const draft = await client.getDocument(`drafts.${baseId(source._id)}`)
  const original = (draft ?? published) as Doc | undefined
  if (!original) throw Error('Save the document first')

  const answer = await client.agent.action.translate({
    schemaId,
    documentId: original._id,
    noWrite: true,
    fromLanguage: { id: from.id, title: from.title },
    toLanguage: { id: to.id, title: to.title },
    // Sent as a value, so a $ sign in the guide is not read as a variable. The API accepts 2,000 characters.
    ...(styleGuide && {
      styleGuide: '$guide',
      styleGuideParams: { guide: { type: 'constant' as const, value: styleGuide.slice(0, 1990) } },
    }),
    ...(settings.protectedPhrases?.length && { protectedPhrases: settings.protectedPhrases }),
  })

  const kept: string[] = []
  const merged = mergeCopy(original, answer, kept) as Doc
  const id = singletonTypes.includes(source._type)
    ? singletonId(source._type, language)
    : translationId(source._id, language)
  const single = singletonTypes.includes(source._type)
  const { _id, _rev, _createdAt, _updatedAt, _system, translation, llms, path, ...content } = merged as Doc &
    Record<string, unknown>
  const home = homePath(language)
  const nextPath =
    existing?.path ??
    (typeof path !== 'string'
      ? undefined
      : source._type === 'home'
        ? home
        : await freePath(
            client,
            `${home === '/' ? '' : home}/${slug(String(merged.title)) || (single ? source._type.toLowerCase() : baseId(id))}`,
            id,
          ))
  const result: Doc = {
    ...(content as Record<string, unknown>),
    _type: source._type,
    _id: `drafts.${id}`,
    language,
    ...(nextPath && { path: nextPath }),
    ...(existing?.llms ? { llms: existing.llms } : {}),
  }
  await client.createOrReplace({
    ...result,
    translation: { source: await sourcePrint(original), result: await copyPrint(result), at: new Date().toISOString() },
  })
  return kept
}

type Shared = { _id: string; _type: string } & Record<string, unknown>
const sharedFields: Record<string, string> = {
  // kit:blog
  category: 'label',
  author: 'bio',
  // /kit:blog
}

/** Categories and authors keep one value per language, so only the empty values are filled. */
export async function readSharedGaps(client: SanityClient) {
  const all = await client.fetch<Shared[]>(
    '*[_type in $types]',
    { types: Object.keys(sharedFields) },
    { perspective: 'drafts' },
  )
  return all.flatMap((doc) => {
    const values = doc[sharedFields[doc._type]] as Record<string, string> | undefined
    const source = values?.[defaultLanguage]
    return source ? languages.slice(1).flatMap(({ id }) => (values?.[id] ? [] : [{ doc, language: id, source }])) : []
  })
}

export async function translateShared(
  client: SanityClient,
  { doc, language, source }: Awaited<ReturnType<typeof readSharedGaps>>[number],
  settings: Settings,
) {
  const to = languages.find(({ id }) => id === language)
  const answer = (await client.agent.action.prompt({
    instruction:
      'Translate the text into $language. Keep these phrases unchanged: $phrases. Reply with JSON {"text": "..."} only. Text: $text',
    instructionParams: {
      language: to?.title ?? language,
      phrases: settings.protectedPhrases?.join(', ') || 'none',
      text: source,
    },
    format: 'json',
  })) as { text?: unknown }
  if (typeof answer?.text !== 'string' || !answer.text.trim()) throw Error('The AI returned no translation')
  const id = doc._id.replace(/^drafts\./, '')
  await client
    .transaction()
    .createIfNotExists({ ...doc, _id: `drafts.${id}` })
    .patch(`drafts.${id}`, (patch) => patch.set({ [`${sharedFields[doc._type]}.${language}`]: answer.text }))
    .commit()
}

/** AI drafts that nobody touched since, ready to publish. */
export async function readyDrafts(client: SanityClient) {
  const drafts = await client.fetch<Doc[]>(
    '*[_id in path("drafts.**") && defined(translation.result)]',
    {},
    { perspective: 'raw' },
  )
  const checked = await Promise.all(
    drafts.map(async (doc) => ((doc.translation as { result: string }).result === (await copyPrint(doc)) ? doc : null)),
  )
  return checked.filter((doc) => doc !== null)
}
export const publish = (client: SanityClient, docs: Doc[]) =>
  client.action(
    docs.map((doc) => ({
      actionType: 'sanity.action.document.publish' as const,
      draftId: doc._id,
      publishedId: doc._id.replace(/^drafts\./, ''),
    })),
  )
