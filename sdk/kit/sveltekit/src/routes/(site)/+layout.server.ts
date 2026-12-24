import { languageOf } from '../../../sanity/languages.ts'
import type { Site } from '../../../sanity/types.ts'
import { getSite } from '../../server/content.ts'
import type { LayoutServerLoad } from './$types'

/** Shown when the site document is not published yet. */
const emptySite: Site = { name: 'Website', metaDescription: '' }

export const load: LayoutServerLoad = async ({ url, locals: { draft } }) => {
  const language = languageOf(url.pathname)
  return { language, draft, site: (await getSite(language, draft)) ?? emptySite }
}
