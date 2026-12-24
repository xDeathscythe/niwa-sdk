import type { Page, Site } from '../sanity/types.ts'
import { words } from './i18n/index.ts'
import { jsonForScript, pageSeo, structuredData } from './server/seo.ts'

const noIndex = <meta name="robots" content="noindex, nofollow" />

/** Title, description, sharing and structured data. src/server/seo.ts decides, this prints it. */
export function Head({ page, site, language }: { page: Page | null; site: Site; language: string }) {
  if (!page)
    return (
      <>
        <title>{`${words(language).notFoundTitle} | ${site.name}`}</title>
        {noIndex}
      </>
    )
  const seo = pageSeo(page, site)
  return (
    <>
      <title>{seo.title}</title>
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
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: jsonForScript escapes the content
        dangerouslySetInnerHTML={{ __html: jsonForScript(structuredData(page, site)) }}
      />
    </>
  )
}
