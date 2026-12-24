import type { ReactNode } from 'react'
import { languageIds } from '../../../../sanity/languages.ts'
import { ByLanguage } from '../../../components/by-language.tsx'
import { NotFound } from '../../../components/layout.tsx'
import { emptySite, Shell } from '../../../components/shell.tsx'
import { getSite } from '../../../server/content.ts'

/** Next.js gives this page no address, so it carries every language and the browser shows one. */
export default async function NotFoundPage() {
  const views: [string, ReactNode][] = await Promise.all(
    languageIds.map(async (language) => [
      language,
      <Shell key={language} site={(await getSite(language)) ?? emptySite} language={language}>
        <NotFound language={language} />
      </Shell>,
    ]),
  )
  return <ByLanguage views={Object.fromEntries(views)} />
}
