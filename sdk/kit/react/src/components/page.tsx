import type { Page } from '../../sanity/types.ts'
import { formatDate, words } from '../i18n/index.ts'
import type { Offer } from '../server/niwa.ts'
// kit:blog
import { Article, BlogIndex } from './article.tsx'
// /kit:blog
import { Sections } from './sections/index.tsx'
import { RichText } from './text.tsx'

/** Picks the view for a document type. A type without its own view shows its sections. */
export function PageView({ page, offers }: { page: Page; offers: Offer[] | null }) {
  switch (page._type) {
    // kit:blog
    case 'article':
      return <Article page={page} />
    case 'blogIndex':
      return <BlogIndex page={page} />
    // /kit:blog
    case 'legal':
      return (
        <article className="wrap py-16 md:py-24">
          <h1 className="title-1">{page.title}</h1>
          {page.validFrom && (
            <p className="text-soft mt-4">
              {words(page.language).validFrom} {formatDate(page.validFrom, page.language)}
            </p>
          )}
          <RichText value={page.body} className="mt-12" />
        </article>
      )
    default: {
      const opens = page.sections?.[0]?._type === 'hero'
      return (
        <>
          {!opens && (
            <div className="wrap pt-16 md:pt-24">
              <h1 className="title-1">{page.title}</h1>
            </div>
          )}
          <Sections sections={page.sections} language={page.language} path={page.path} offers={offers} />
        </>
      )
    }
  }
}

/** How many offers from Niwa the page shows. */
export const offersOn = (page: Page) =>
  Math.max(0, ...(page.sections ?? []).map((section) => (section._type === 'offers' ? section.count : 0)))
