import type { ReactNode } from 'react'
import { projectId } from '../sanity/project.ts'
import type { Page, Site } from '../sanity/types.ts'
import { asset } from './assets.ts'
import { NotFound } from './components/layout.tsx'
import { PageView } from './components/page.tsx'
import { Scripts, Shell } from './components/shell.tsx'
import { words } from './i18n/index.ts'
import type { Offer } from './server/niwa.ts'
import { jsonForScript, type PageSeo, pageSeo, structuredData } from './server/seo.ts'

function Document({
  language,
  title,
  head,
  children,
}: Record<'language' | 'title', string> & Record<'head' | 'children', ReactNode>) {
  return (
    <html lang={language}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <title>{title}</title>
        {head}
      </head>
      <body>{children}</body>
    </html>
  )
}

const styles = <link rel="stylesheet" href={asset('src/styles.css')} />
const noIndex = <meta name="robots" content="noindex, nofollow" />

function Seo({ seo }: { seo: PageSeo }) {
  return (
    <>
      {!seo.index && noIndex}
      <meta name="description" content={seo.description} />
      <link rel="canonical" href={seo.canonical} />
      {seo.alternates.map(({ language, url }) => (
        <link key={language} rel="alternate" hrefLang={language} href={url} />
      ))}
      {seo.markdown && <link rel="alternate" type="text/markdown" href={seo.markdown} />}
      <meta property="og:type" content={seo.type} />
      <meta property="og:title" content={seo.title} />
      <meta property="og:description" content={seo.description} />
      <meta property="og:url" content={seo.canonical} />
      <meta property="og:site_name" content={seo.siteName} />
      <meta property="og:locale" content={seo.locale} />
      {seo.image && (
        <>
          <meta property="og:image" content={seo.image.url} />
          <meta property="og:image:width" content={String(seo.image.width)} />
          <meta property="og:image:height" content={String(seo.image.height)} />
          <meta property="og:image:alt" content={seo.image.alt} />
        </>
      )}
      {seo.type === 'article' && (
        <>
          <meta property="article:published_time" content={seo.publishedAt} />
          <meta property="article:modified_time" content={seo.updatedAt} />
        </>
      )}
      <meta name="twitter:card" content={seo.image ? 'summary_large_image' : 'summary'} />
    </>
  )
}

type Props = { page: Page | null; site: Site; language: string; offers: Offer[] | null; draft: boolean }

export function SiteDocument({ page, site, language, offers, draft }: Props) {
  const seo = page && pageSeo(page, site)
  return (
    <Document
      language={language}
      title={seo ? seo.title : `${words(language).notFoundTitle} | ${site.name}`}
      head={
        <>
          {styles}
          {seo ? <Seo seo={seo} /> : noIndex}
          {page && (
            <script
              type="application/ld+json"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: jsonForScript escapes the content
              dangerouslySetInnerHTML={{ __html: jsonForScript(structuredData(page, site)) }}
            />
          )}
        </>
      }
    >
      <Shell site={site} language={language} translations={page?.translations} preview={draft}>
        {page ? <PageView page={page} offers={offers} /> : <NotFound language={language} />}
      </Shell>
      <Scripts language={language} />
      <script type="module" src={asset('src/client/elements.ts')} />
      {draft && <script type="module" src={asset('src/client/preview.ts')} />}
    </Document>
  )
}

/** Sanity does not answer. The page needs nothing from it. */
export function ErrorDocument({ language }: { language: string }) {
  const t = words(language)
  return (
    <Document
      language={language}
      title={t.errorTitle}
      head={
        <>
          {styles}
          {noIndex}
        </>
      }
    >
      <main className="wrap py-28">
        <h1 className="title-1">{t.errorTitle}</h1>
        {/* A form without an address opens the same page again. */}
        <form className="mt-8">
          <button type="submit" className="button">
            {t.retry}
          </button>
        </form>
      </main>
    </Document>
  )
}

export function StudioDocument() {
  return (
    <Document language="en" title="Studio" head={noIndex}>
      {projectId ? (
        <>
          <div id="studio" />
          <script type="module" src={asset('src/client/studio.ts')} />
        </>
      ) : (
        <p style={{ font: '1rem system-ui', padding: '3rem' }}>Run “npm run setup” to connect a Sanity project.</p>
      )}
    </Document>
  )
}
