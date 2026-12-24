// Every address of the site. Pages come from Sanity, so they do not get routes of their own.
import { Hono } from 'hono'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { defaultLanguage, languageIds, languageOf } from '../sanity/languages.ts'
import { offersOn } from './components/page.tsx'
import { emptySite } from './components/shell.tsx'
import { ErrorDocument, SiteDocument, StudioDocument } from './document.tsx'
import { before, withHeaders } from './server/before.ts'
import { contact } from './server/contact.ts'
import { cleanPath, getPage, getRedirect, getSite } from './server/content.ts'
import * as files from './server/files.ts'
import { clearContent } from './server/load.ts'
import { getOffers } from './server/niwa.ts'
import { isPreview, startPreview, stopPreview } from './server/preview.ts'
import { revalidate } from './server/webhook.ts'

// Plain HTML: nothing starts React in the browser.
const html = (document: ReactNode) => `<!doctype html>${renderToString(document)}`

const app = new Hono()

app.use(async (c, next) => {
  const answer = await before(c.req.raw)
  if (answer) c.res = answer
  else await next()
  c.res = withHeaders(c.res)
})

app.get('/robots.txt', () => files.robots())
app.get('/sitemap.xml', () => files.sitemap())
for (const language of languageIds) {
  const prefix = language === defaultLanguage ? '' : `/${language}`
  app.get(`${prefix}/llms.txt`, () => files.llms(language))
  // kit:blog
  app.get(`${prefix}/feed.xml`, () => files.feed(language))
  // /kit:blog
}

app.post('/api/contact', (c) => contact(c.req.raw))
app.post('/api/revalidate', (c) => revalidate(c.req.raw, clearContent))
app.get('/api/draft/enable', (c) => startPreview(c.req.raw))
// The Studio opens the address, the bar on the page sends a form.
app.on(['GET', 'POST'], '/api/draft/disable', () => stopPreview())

app.get('/studio/*', (c) => c.html(html(<StudioDocument />)))

app.get('*', async (c) => {
  const draft = isPreview(c.req.raw)
  const path = cleanPath(new URL(c.req.url).pathname)
  const language = languageOf(path)
  const [page, site] = await Promise.all([getPage(path, draft), getSite(language, draft)])
  if (!page) {
    const moved = await getRedirect(path)
    if (moved) return c.redirect(moved.to, moved.permanent ? 308 : 307)
  }
  const count = page ? offersOn(page) : 0
  const offers = count ? await getOffers(language, count) : null
  return c.html(
    html(<SiteDocument page={page} site={site ?? emptySite} language={language} offers={offers} draft={draft} />),
    page ? 200 : 404,
  )
})

app.onError((error, c) => {
  console.error(error)
  return c.html(html(<ErrorDocument language={languageOf(new URL(c.req.url).pathname)} />), 500)
})

export default app
