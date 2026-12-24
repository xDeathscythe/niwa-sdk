import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { VisualEditing } from 'next-sanity/visual-editing'
import { cache, ViewTransition } from 'react'
import { defaultLanguage, languageIds } from '../../../../../sanity/languages.ts'
import { offersOn, PageView } from '../../../../components/page.tsx'
import { emptySite, Shell } from '../../../../components/shell.tsx'
import { cleanPath, getInventory, getPage, getRedirect, getSite } from '../../../../server/content.ts'
import { getOffers } from '../../../../server/niwa.ts'
import { jsonForScript, pageSeo, structuredData } from '../../../../server/seo.ts'

type Props = { params: Promise<{ lang: string; path?: string[] }> }

const read = cache(async (path: string) => {
  const { isEnabled: draft } = await draftMode()
  return { draft, page: await getPage(path, draft) }
})
const readSite = cache(
  async (language: string) => (await getSite(language, (await draftMode()).isEnabled)) ?? emptySite,
)

const address = async (params: Props['params']) => {
  const { lang, path = [] } = await params
  const segments = lang === defaultLanguage ? path : [lang, ...path]
  return { lang: languageIds.includes(lang) ? lang : defaultLanguage, path: cleanPath(`/${segments.join('/')}`) }
}

/** Every page is made during the build. A page published later is made on its first visit. */
export async function generateStaticParams() {
  return (await getInventory()).map(({ language, path }) => {
    const segments = path.split('/').filter(Boolean)
    return { lang: language, path: language === defaultLanguage ? segments : segments.slice(1) }
  })
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, path } = await address(params)
  const [{ page }, site] = await Promise.all([read(path), readSite(lang)])
  if (!page) return {}
  const seo = pageSeo(page, site)
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.index ? undefined : { index: false, follow: false },
    alternates: {
      canonical: seo.canonical,
      languages: Object.fromEntries(seo.alternates.map(({ language, url }) => [language, url])),
      types: seo.markdown ? { 'text/markdown': seo.markdown } : undefined,
    },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: seo.canonical,
      siteName: seo.siteName,
      locale: seo.locale,
      images: seo.image ? [seo.image] : undefined,
      ...(seo.type === 'article'
        ? { type: 'article', publishedTime: seo.publishedAt, modifiedTime: seo.updatedAt }
        : { type: 'website' }),
    },
    twitter: { card: seo.image ? 'summary_large_image' : 'summary' },
  }
}

export default async function SitePage({ params }: Props) {
  const { lang, path } = await address(params)
  const [{ page, draft }, site] = await Promise.all([read(path), readSite(lang)])
  if (!page) {
    const moved = await getRedirect(path)
    if (moved) return moved.permanent ? permanentRedirect(moved.to) : redirect(moved.to)
    notFound()
  }
  const count = offersOn(page)
  return (
    <Shell site={site} language={lang} translations={page.translations} preview={draft}>
      <ViewTransition>
        <PageView page={page} offers={count ? await getOffers(lang, count) : null} />
      </ViewTransition>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: jsonForScript escapes the content
        dangerouslySetInnerHTML={{ __html: jsonForScript(structuredData(page, site)) }}
      />
      {draft && <VisualEditing />}
    </Shell>
  )
}
