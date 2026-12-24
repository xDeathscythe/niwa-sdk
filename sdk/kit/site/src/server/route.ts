// Decides what happens to an address before a page is made. The Next.js proxy and the Astro
// middleware both call this, so the two editions answer the same way.
import { defaultLanguage, homePath, languageIds, publicLanguages } from '../../sanity/languages.ts'

export type Route =
  | { type: 'redirect'; to: string; status: 307 | 308 }
  | { type: 'markdown'; path: string }
  /** A file, the Studio or an API. */
  | { type: 'pass' }
  /** An address that cannot be read. Answer 400. */
  | { type: 'invalid' }
  | { type: 'page'; path: string; language: string }

/** Agents ask for text/markdown. Browsers never do. */
export const wantsMarkdown = (accept: string | null) => {
  if (!accept?.includes('text/markdown')) return false
  const quality = (type: string) => {
    const entry = accept.split(',').find((part) => part.trim().split(';')[0].trim() === type)
    if (!entry) return 0
    const value = Number(/;\s*q=([\d.]+)/.exec(entry)?.[1] ?? 1)
    return Number.isNaN(value) ? 0 : value
  }
  return quality('text/markdown') > 0 && quality('text/markdown') >= quality('text/html')
}

/** The best language of the site for a visitor, or null when none matches. */
export function preferredLanguage(header: string | null, available = publicLanguages.map(({ id }) => id)) {
  const wanted = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag, ...options] = part.trim().split(';')
      const q = options.map((option) => option.trim()).find((option) => option.startsWith('q='))
      return { tag: tag.toLowerCase(), q: q ? Number(q.slice(2)) || 0 : 1 }
    })
    .filter(({ tag, q }) => tag && q > 0)
    .sort((a, b) => b.q - a.q)
  for (const { tag } of wanted) {
    // sr-Latn-RS finds sr-Latn first. A reader of sr-RS still gets it rather than another language.
    const match =
      available.filter((id) => `${tag}-`.startsWith(`${id.toLowerCase()}-`)).sort((a, b) => b.length - a.length)[0] ??
      available.find((id) => id.toLowerCase().split('-')[0] === tag.split('-')[0])
    if (match) return match
  }
  return null
}

const contentFiles = ['llms.txt', 'feed.xml']
const isFile = (path: string) => {
  const last = path.slice(path.lastIndexOf('/') + 1)
  return /\.[a-z0-9]+$/i.test(last) && !last.endsWith('.md') && !contentFiles.includes(last)
}

const readable = (path: string) => {
  try {
    return Boolean(decodeURI(path))
  } catch {
    return false
  }
}

export function route(request: Request): Route {
  const url = new URL(request.url)
  const { pathname } = url
  if (!readable(pathname)) return { type: 'invalid' }
  const [, first = '', ...rest] = pathname.split('/')
  if (['api', 'studio', '_next', '_astro', '_vercel'].includes(first) || isFile(pathname)) return { type: 'pass' }
  // Two slashes at the start would be the address of another site.
  if (pathname.startsWith('//')) return { type: 'invalid' }
  // The default language has no prefix, so the prefixed address would be a second copy.
  if (first === defaultLanguage && languageIds.length > 1)
    return { type: 'redirect', to: `/${rest.join('/').replace(/^\/+/, '')}${url.search}`, status: 308 }
  if (pathname.endsWith('.md')) {
    const path = pathname.slice(0, -3)
    return { type: 'markdown', path: path === '/index' ? '/' : path }
  }
  if (wantsMarkdown(request.headers.get('accept'))) return { type: 'markdown', path: pathname }
  // Only the homepage follows the browser language, and only for someone who arrives from outside.
  // Inside the site the visitor has already chosen, so no cookie is needed to remember it.
  if (pathname === '/' && languageIds.length > 1 && request.headers.get('sec-fetch-site') !== 'same-origin') {
    const language = preferredLanguage(request.headers.get('accept-language'))
    if (language && language !== defaultLanguage)
      return { type: 'redirect', to: homePath(language) + url.search, status: 307 }
  }
  const language = languageIds.length > 1 && languageIds.includes(first) ? first : defaultLanguage
  return { type: 'page', path: pathname, language }
}
