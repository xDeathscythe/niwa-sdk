// Files made from content: sitemap.xml, robots.txt, llms.txt, feed.xml and the Markdown pages.
// Each function answers a request. The route files of both editions only pass it on.
import { defaultLanguage, homePath, languageOf, publicLanguages } from '../../sanity/languages.ts'
import type { InventoryItem } from '../../sanity/types.ts'
import { cleanPath, getInventory, getPage, getSite } from './content.ts'
import { pageMarkdown } from './markdown.ts'
import { alternates } from './seo.ts'
import { absolute, indexable, origin } from './site-url.ts'

const xml = (text: string) =>
  text
    // Control characters are not allowed in XML, escaped or not.
    // biome-ignore lint/suspicious/noControlCharactersInRegex: this removes them
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

// No shared cache may keep these files: the webhook could not clear it.
const answer = (body: string, type: string, headers: Record<string, string> = {}) =>
  new Response(body, {
    headers: {
      'content-type': `${type}; charset=utf-8`,
      'cache-control': 'public, max-age=0, must-revalidate',
      ...headers,
    },
  })
const missing = (text = 'Not found') =>
  new Response(text, {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })

const listed = (items: InventoryItem[]) => items.filter((item) => !item.noIndex)

export async function sitemap() {
  const rows = listed(await getInventory()).map((item) =>
    [
      '<url>',
      `<loc>${xml(absolute(item.path))}</loc>`,
      `<lastmod>${xml(item._updatedAt)}</lastmod>`,
      ...alternates(item.translations).map(
        ({ language, url }) => `<xhtml:link rel="alternate" hreflang="${language}" href="${xml(url)}"/>`,
      ),
      '</url>',
    ].join(''),
  )
  return answer(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join('\n')}\n</urlset>\n`,
    'application/xml',
  )
}

export function robots() {
  const rules = indexable() ? `Allow: /\nDisallow: /api/\nDisallow: /studio` : 'Disallow: /'
  return answer(`User-agent: *\n${rules}\n\nSitemap: ${origin}/sitemap.xml\n`, 'text/plain')
}

/** The list of pages for AI agents, in the language of the address: /llms.txt and /it/llms.txt. */
export async function llms(language: string) {
  const site = await getSite(language)
  if (!site || site.serveLlms === false) return missing()
  if (site.llms) return answer(site.llms.replaceAll('{origin}', origin), 'text/plain')
  const pages = listed(await getInventory()).filter((item) => item.language === language)
  const row = (item: InventoryItem) =>
    `- [${item.title}](${absolute(item.path)})${item.description ? `: ${item.description.replace(/\s+/g, ' ')}` : ''}`
  const group = (title: string, items: InventoryItem[]) =>
    items.length ? [`## ${title}`, items.map(row).join('\n')] : []
  const others = publicLanguages.filter(({ id }) => id !== language)
  return answer(
    `${[
      `# ${site.name}`,
      `> ${site.metaDescription}`,
      'Add .md to the address of a page, or ask for text/markdown, to read it as Markdown.',
      ...group(
        'Pages',
        pages.filter((item) => item._type !== 'article'),
      ),
      ...group(
        'Articles',
        pages.filter((item) => item._type === 'article'),
      ),
      ...(others.length
        ? [
            '## Other languages',
            others
              .map(({ id, title }) => `- [${title}](${origin}${id === defaultLanguage ? '' : homePath(id)}/llms.txt)`)
              .join('\n'),
          ]
        : []),
    ].join('\n\n')}\n`,
    'text/plain',
  )
}

// kit:blog
export async function feed(language: string) {
  const site = await getSite(language)
  const articles = listed(await getInventory())
    .filter((item) => item._type === 'article' && item.language === language)
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))
    .slice(0, 50)
  const items = articles.map(
    (item) =>
      `<item><title>${xml(item.title)}</title><link>${xml(absolute(item.path))}</link><guid>${xml(absolute(item.path))}</guid>` +
      `<pubDate>${new Date(String(item.publishedAt)).toUTCString()}</pubDate><description>${xml(item.excerpt ?? '')}</description></item>`,
  )
  return answer(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${xml(site?.name ?? '')}</title><link>${xml(absolute(homePath(language)))}</link>` +
      `<description>${xml(site?.metaDescription ?? '')}</description><language>${language}</language>${items.join('')}</channel></rss>\n`,
    'application/rss+xml',
  )
}
// /kit:blog

/** One page as Markdown, for /about.md and for requests that accept text/markdown. */
export async function markdown(address: string) {
  const path = cleanPath(address)
  const [page, site] = await Promise.all([getPage(path), getSite(languageOf(path))])
  if (!page || !site) return missing()
  if (page.serveMarkdown === false) return missing('This page has no Markdown version')
  return answer(pageMarkdown(page, site), 'text/markdown', {
    vary: 'Accept',
    // The HTML page is the one to show in search results.
    link: `<${absolute(page.path)}>; rel="canonical"`,
    'content-language': page.language,
  })
}
