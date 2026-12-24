import { languageOf } from '../../sanity/languages.ts'
import type { Site } from '../../sanity/types.ts'
import { cleanPath, getPage, getRedirect, getSite } from './content.ts'
import { getOffers, niwaScript } from './niwa.ts'
import { jsonForScript, pageSeo, structuredData } from './seo.ts'

/** Shown when the site document is not published yet. */
const emptySite: Site = { name: 'Website', metaDescription: '' }

/** Everything that src/pages/[...path].vue shows for an address. */
export async function getView(address: string, draft: boolean) {
  const path = cleanPath(address)
  const language = languageOf(path)
  const [page, found] = await Promise.all([getPage(path, draft), getSite(language, draft)])
  const site = found ?? emptySite
  const offers = Math.max(0, ...(page?.sections ?? []).map((item) => (item._type === 'offers' ? item.count : 0)))
  return {
    page,
    site,
    language,
    draft,
    moved: page ? null : await getRedirect(path),
    offers: offers ? await getOffers(language, offers) : null,
    seo: page && pageSeo(page, site),
    structured: page && jsonForScript(structuredData(page, site)),
    niwa: niwaScript,
  }
}

declare module 'h3' {
  interface H3EventContext {
    /** Reads the page of this request. Set by src/server/middleware/site.ts. */
    view: () => ReturnType<typeof getView>
  }
}
