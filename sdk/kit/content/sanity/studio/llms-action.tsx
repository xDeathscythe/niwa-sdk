import { useToast } from '@sanity/ui/toast'
import { useState } from 'react'
import { type DocumentActionComponent, useClient } from 'sanity'
import { defaultLanguage } from '../languages.ts'
import { inventoryQuery } from '../queries.ts'
import type { InventoryItem } from '../types.ts'
import { apiVersion } from './translate.ts'

/**
 * “Draft llms.txt” on the site document. The model writes descriptions only.
 * Titles and addresses come from the content, so it cannot invent a page.
 */
export const DraftLlmsAction: DocumentActionComponent = ({ id, draft, published }) => {
  const client = useClient({ apiVersion })
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const site = (draft ?? published) as { name?: string; metaDescription?: string; language?: string } | null
  if (!site) return null

  async function write() {
    setBusy(true)
    try {
      const all = await client.fetch<InventoryItem[]>(
        inventoryQuery,
        { languages: [site?.language ?? defaultLanguage], language: site?.language ?? defaultLanguage },
        { perspective: 'drafts' },
      )
      // ponytail: one request for the first 150 pages, split it into batches for a larger site.
      const pages = all.filter((page) => !page.noIndex).slice(0, 150)
      const answer = (await client.agent.action.prompt({
        instruction:
          'Write one plain sentence for each page, in the language of its title, that says what a reader finds there. Use only the given facts. Reply with a JSON object whose keys are the given ids and whose values are the sentences. Pages: $pages',
        instructionParams: {
          pages: JSON.stringify(pages.map((page) => ({ id: page._id, title: page.title, about: page.description }))),
        },
        format: 'json',
      })) as unknown as Record<string, unknown>
      const lines = pages.map((page) => {
        const about = answer[page._id]
        const text = typeof about === 'string' ? about.replace(/\s+/g, ' ').trim() : page.description
        return `- [${page.title}]({origin}${page.path})${text ? `: ${text}` : ''}`
      })
      const llms = `# ${site?.name}\n\n> ${site?.metaDescription}\n\n## Pages\n\n${lines.join('\n')}\n`
      const bare = id.replace(/^drafts\./, '')
      await client
        .transaction()
        .createIfNotExists({ ...(draft ?? published), _id: `drafts.${bare}` } as { _id: string; _type: string })
        .patch(`drafts.${bare}`, (patch) => patch.set({ llms }))
        .commit()
      toast.push({ status: 'success', title: 'Draft written', description: 'Read it under “AI agents”, then publish.' })
    } catch (error) {
      toast.push({ status: 'error', title: 'No draft written', description: (error as Error).message })
    } finally {
      setBusy(false)
    }
  }
  return { label: busy ? 'Writing…' : 'Draft llms.txt', disabled: busy, onHandle: () => void write() }
}
DraftLlmsAction.displayName = 'DraftLlmsAction'
