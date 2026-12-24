import { error, redirect } from '@sveltejs/kit'
import { cleanPath, getPage, getRedirect } from '../../../server/content.ts'
import { getOffers } from '../../../server/niwa.ts'
import { jsonForScript, pageSeo, structuredData } from '../../../server/seo.ts'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ url, locals, parent }) => {
  const path = cleanPath(url.pathname)
  const [page, { site, language }] = await Promise.all([getPage(path, locals.draft), parent()])
  if (!page) {
    const moved = await getRedirect(path)
    if (moved) redirect(moved.permanent ? 308 : 307, moved.to, { external: true })
    error(404, 'Not found')
  }
  const offers = Math.max(0, ...(page.sections ?? []).map((item) => (item._type === 'offers' ? item.count : 0)))
  return {
    page,
    offers: offers ? await getOffers(language, offers) : null,
    seo: pageSeo(page, site),
    structured: jsonForScript(structuredData(page, site)),
  }
}
