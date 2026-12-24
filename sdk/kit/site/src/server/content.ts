// What a request for an address means. Pages, Markdown, the sitemap and the feed all start here.
import { defaultLanguage, languageOf, publicLanguages } from '../../sanity/languages.ts'
import { inventoryQuery, pageQuery, redirectsQuery, siteQuery } from '../../sanity/queries.ts'
import type { InventoryItem, Page, Redirect, Site } from '../../sanity/types.ts'
import { load } from './load.ts'
import { origin } from './site-url.ts'

export const cleanPath = (path: string) => {
  let decoded = path
  try {
    decoded = decodeURI(path)
  } catch {
    // An address that is not valid stays as it is and finds no page.
  }
  return decoded.replace(/(.)\/+$/, '$1') || '/'
}

export const getPage = (path: string, draft = false) =>
  load<Page | null>(pageQuery, { path, language: languageOf(path), preview: draft }, { draft })

export const getSite = (language: string, draft = false) => load<Site | null>(siteQuery, { language }, { draft })

export const getInventory = () =>
  load<InventoryItem[]>(inventoryQuery, { languages: publicLanguages.map(({ id }) => id), language: defaultLanguage })

export async function getRedirect(path: string) {
  const all = await load<Redirect[]>(redirectsQuery, {})
  const found = all.find((redirect) => cleanPath(redirect.from) === path)
  if (!found) return null
  // The Studio checks this too. Never send a visitor to an address with an unexpected form.
  if (!/^(?:\/(?!\/)|https:\/\/)/.test(found.to)) return null
  const { origin: host, href } = new URL(found.to, origin)
  return { to: host === origin ? href.slice(origin.length) : href, permanent: found.permanent !== false }
}
