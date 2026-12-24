// Every page of the site. They come from Sanity, so they do not get route files of their own.
import { createFileRoute, redirect } from '@tanstack/react-router'
import { createServerOnlyFn } from '@tanstack/react-start'
import { getRequest, setResponseStatus } from '@tanstack/react-start/server'
import { languageOf } from '../../sanity/languages.ts'
import { NotFound } from '../components/layout.tsx'
import { offersOn, PageView } from '../components/page.tsx'
import { emptySite, Scripts, Shell } from '../components/shell.tsx'
import { words } from '../i18n/index.ts'
import { cleanPath, getPage, getRedirect, getSite } from '../server/content.ts'
import { getOffers } from '../server/niwa.ts'
import { isPreview } from '../server/preview.ts'
import { pageSeo, structuredData } from '../server/seo.ts'

// Not createServerFn: the browser never calls it, and the build finds such functions only through browser code.
const readPage = createServerOnlyFn(async () => {
  const request = getRequest()
  const draft = isPreview(request)
  const path = cleanPath(new URL(request.url).pathname)
  const language = languageOf(path)
  const [page, site] = await Promise.all([getPage(path, draft), getSite(language, draft)])
  if (!page) {
    const moved = await getRedirect(path)
    if (moved) throw redirect({ href: moved.to, statusCode: moved.permanent ? 308 : 307 })
    setResponseStatus(404)
  }
  const count = page ? offersOn(page) : 0
  const offers = count ? await getOffers(language, count) : null
  return { page, site: site ?? emptySite, language, offers, draft }
})

export const Route = createFileRoute('/$')({
  loader: () => readPage(),
  head: ({ loaderData }) => {
    // An error page has no data. It brings its own title.
    if (!loaderData) return {}
    const { page, site, language } = loaderData
    const noIndex = { name: 'robots', content: 'noindex, nofollow' }
    if (!page) return { meta: [{ title: `${words(language).notFoundTitle} | ${site.name}` }, noIndex] }
    const seo = pageSeo(page, site)
    return {
      meta: [
        { title: seo.title },
        ...(seo.index ? [] : [noIndex]),
        { name: 'description', content: seo.description },
        { property: 'og:type', content: seo.type },
        { property: 'og:title', content: seo.title },
        { property: 'og:description', content: seo.description },
        { property: 'og:url', content: seo.canonical },
        { property: 'og:site_name', content: seo.siteName },
        { property: 'og:locale', content: seo.locale },
        ...(seo.image
          ? [
              { property: 'og:image', content: seo.image.url },
              { property: 'og:image:width', content: String(seo.image.width) },
              { property: 'og:image:height', content: String(seo.image.height) },
              { property: 'og:image:alt', content: seo.image.alt },
            ]
          : []),
        ...(seo.type === 'article'
          ? [
              { property: 'article:published_time', content: seo.publishedAt },
              { property: 'article:modified_time', content: seo.updatedAt },
            ]
          : []),
        { name: 'twitter:card', content: seo.image ? 'summary_large_image' : 'summary' },
        { 'script:ld+json': structuredData(page, site) },
      ],
      links: [
        { rel: 'canonical', href: seo.canonical },
        ...seo.alternates.map(({ language, url }) => ({ rel: 'alternate', hrefLang: language, href: url })),
        ...(seo.markdown ? [{ rel: 'alternate', type: 'text/markdown', href: seo.markdown }] : []),
      ],
    }
  },
  component: Page,
})

function Page() {
  const { page, site, language, offers, draft } = Route.useLoaderData()
  return (
    <>
      <Shell site={site} language={language} translations={page?.translations} preview={draft}>
        {page ? <PageView page={page} offers={offers} /> : <NotFound language={language} />}
      </Shell>
      <Scripts language={language} />
    </>
  )
}
