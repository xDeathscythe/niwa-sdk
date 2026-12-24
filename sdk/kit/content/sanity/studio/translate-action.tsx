import { useToast } from '@sanity/ui/toast'
import { useState } from 'react'
import { type DocumentActionComponent, useClient, useWorkspaceSchemaId } from 'sanity'
import { translationState } from '../copy.ts'
import { baseId, defaultLanguage, languages, singletonId, translationId } from '../languages.ts'
import { singletonTypes } from '../roles.ts'
import { apiVersion, type Doc, readSettings, reserve, translate } from './translate.ts'

/** “Translate with AI” in the publish menu of every translated document. */
export const TranslateAction: DocumentActionComponent = ({ draft, published, type }) => {
  const client = useClient({ apiVersion })
  const schemaId = useWorkspaceSchemaId()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [edited, setEdited] = useState<string[] | null>(null)
  const source = (draft ?? published) as Doc | null
  if (languages.length === 1 || !source || (source.language ?? defaultLanguage) !== defaultLanguage) return null

  const read = async (language: string) => {
    const id = singletonTypes.includes(type) ? singletonId(type, language) : translationId(source._id, language)
    return ((await client.getDocument(`drafts.${id}`)) ?? (await client.getDocument(id)) ?? undefined) as
      | Doc
      | undefined
  }

  async function run(confirmed: boolean) {
    if (!source) return
    setBusy(true)
    setEdited(null)
    try {
      const settings = await readSettings(client)
      const jobs = await Promise.all(
        languages.slice(1).map(async ({ id }) => {
          const existing = await read(id)
          return { source, language: id, existing, state: await translationState(source, existing) }
        }),
      )
      const byHand = jobs.filter((job) => job.state === 'edited')
      if (byHand.length && !confirmed) return setEdited(byHand.map((job) => job.language))
      await reserve(client, jobs.length, settings.perDay)
      for (const job of jobs) {
        const kept = await translate(client, schemaId, job, settings)
        const title = languages.find(({ id }) => id === job.language)?.title
        toast.push({
          status: kept.length ? 'warning' : 'success',
          title: `${title}: draft saved`,
          description: kept.length ? `Not translated: ${kept.join(', ')}` : undefined,
        })
      }
    } catch (error) {
      toast.push({ status: 'error', title: 'Translation stopped', description: (error as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return {
    label: busy ? 'Translating…' : 'Translate with AI',
    disabled: busy,
    title: `Saves a draft in ${languages
      .slice(1)
      .map(({ title }) => title)
      .join(', ')}`,
    onHandle: () => void run(false),
    dialog: edited && {
      type: 'confirm',
      tone: 'critical',
      message: `Someone edited the translation by hand (${edited.join(', ')}). Replace it with a new AI draft of ${baseId(source._id)}?`,
      confirmButtonText: 'Replace',
      onConfirm: () => void run(true),
      onCancel: () => setEdited(null),
    },
  }
}
TranslateAction.displayName = 'TranslateAction'
