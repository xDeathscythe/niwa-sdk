import { defaultLanguage, homePath, languages, publicLanguages } from '../../sanity/languages.ts'
import type { Page, Section, Site } from '../../sanity/types.ts'
import { shareImage } from './image.ts'
import { plainText } from './markdown.ts'
import { absolute, indexable, origin } from './site-url.ts'

/** Addresses of a page in every language. Empty on a site with one language. */
export const alternates = (all: Page['translations']) => {
  const translations = all.filter(({ language }) => publicLanguages.some(({ id }) => id === language))
  if (translations.length < 2) return []
  const fallback = translations.find(({ language }) => language === defaultLanguage)
  return [
    ...translations.map(({ language, path }) => ({ language, url: absolute(path) })),
    ...(fallback ? [{ language: 'x-default', url: absolute(fallback.path) }] : []),
  ]
}

export function pageSeo(page: Page, site: Site) {
  const home = page.path === homePath(page.language)
  const name = page.seo?.metaTitle || page.title
  const image = shareImage(page.seo?.shareImage) ?? shareImage(page.cover) ?? shareImage(site.shareImage)
  return {
    title: page.seo?.metaTitle ? name : home ? `${name} | ${site.name}` : `${name} | ${site.name}`,
    description: page.seo?.metaDescription || page.excerpt || page.text || site.metaDescription,
    canonical: absolute(page.path),
    index: indexable() && !page.seo?.noIndex,
    alternates: alternates(page.translations),
    locale: languages.find(({ id }) => id === page.language)?.locale ?? page.language,
    type: page._type === 'article' ? ('article' as const) : ('website' as const),
    siteName: site.name,
    image: image && { ...image, url: new URL(image.url, origin).href },
    publishedAt: page.publishedAt,
    updatedAt: page._updatedAt,
    markdown: page.serveMarkdown === false ? undefined : markdownUrl(page.path),
  }
}
export type PageSeo = ReturnType<typeof pageSeo>
export const markdownUrl = (path: string) => absolute(path === '/' ? '/index.md' : `${path}.md`)

const organizationId = `${origin}/#organization`

const questionsIn = (sections: Section[] | null | undefined) =>
  (sections ?? []).flatMap((section) => (section._type === 'questions' ? section.items : []))

/** Structured data. It repeats what the page shows and adds nothing a reader cannot see. */
export function structuredData(page: Page, site: Site) {
  const url = absolute(page.path)
  const seo = pageSeo(page, site)
  const home = homePath(page.language)
  const questions = questionsIn(page.sections)
  const trail = [
    { name: site.name, path: home },
    ...(page.index ? [{ name: page.index.title, path: page.index.path }] : []),
    { name: page.title, path: page.path },
  ]
  const address = site.address && Object.values(site.address).some(Boolean) ? site.address : undefined
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': organizationId,
        name: site.name,
        url: origin,
        ...(site.logo?.asset && { logo: new URL(site.logo.asset.url, origin).href }),
        ...(site.email && { email: site.email }),
        ...(site.phone && { telephone: site.phone }),
        ...(site.profiles?.length && { sameAs: site.profiles }),
        ...(address && {
          address: {
            '@type': 'PostalAddress',
            streetAddress: address.street,
            postalCode: address.postalCode,
            addressLocality: address.city,
            addressCountry: address.country,
          },
        }),
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        url: origin,
        name: site.name,
        publisher: { '@id': organizationId },
      },
      {
        '@type': 'WebPage',
        '@id': url,
        url,
        name: page.title,
        description: seo.description,
        inLanguage: page.language,
        dateModified: page._updatedAt,
        isPartOf: { '@id': `${origin}/#website` },
      },
      ...(page.path === home
        ? []
        : [
            {
              '@type': 'BreadcrumbList',
              itemListElement: trail.map((step, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: step.name,
                item: absolute(step.path),
              })),
            },
          ]),
      ...(page._type === 'article'
        ? [
            {
              '@type': 'BlogPosting',
              headline: page.title,
              description: page.excerpt,
              inLanguage: page.language,
              datePublished: page.publishedAt,
              dateModified: page._updatedAt,
              mainEntityOfPage: { '@id': url },
              publisher: { '@id': organizationId },
              ...(seo.image && { image: seo.image.url }),
              ...(page.author && { author: { '@type': 'Person', name: page.author.name, url: page.author.url } }),
            },
          ]
        : []),
      ...(questions.length
        ? [
            {
              '@type': 'FAQPage',
              '@id': `${url}#questions`,
              mainEntity: questions.map((item) => ({
                '@type': 'Question',
                name: item.question,
                acceptedAnswer: { '@type': 'Answer', text: plainText(item.body) },
              })),
            },
          ]
        : []),
    ],
  }
}

/** JSON for a script element. A closing tag inside the content cannot end the script. */
export const jsonForScript = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')
