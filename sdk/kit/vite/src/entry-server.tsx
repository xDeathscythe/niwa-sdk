// Every address of the site. Pages come from Sanity, so they do not get routes of their own.
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { defaultLanguage, languageIds, languageOf } from '../sanity/languages.ts'
import { projectId } from '../sanity/project.ts'
import { NotFound } from './components/layout.tsx'
import { offersOn, PageView } from './components/page.tsx'
import { emptySite, Scripts, Shell } from './components/shell.tsx'
import { Head } from './head.tsx'
import { words } from './i18n/index.ts'
import { before, withHeaders } from './server/before.ts'
import { contact } from './server/contact.ts'
import { cleanPath, getPage, getRedirect, getSite } from './server/content.ts'
import * as files from './server/files.ts'
import { clearContent } from './server/load.ts'
import { getOffers } from './server/niwa.ts'
import { isPreview, startPreview, stopPreview } from './server/preview.ts'
import { revalidate } from './server/webhook.ts'

/** Reads index.html or studio.html with the addresses that Vite gave to scripts and styles. */
type Template = (file: string) => string | Promise<string>
type Answer = (request: Request) => Response | Promise<Response>

const routes: Record<string, Answer> = {
  'GET /robots.txt': files.robots,
  'GET /sitemap.xml': files.sitemap,
  'POST /api/contact': contact,
  'POST /api/revalidate': (request) => revalidate(request, clearContent),
  'GET /api/draft/enable': startPreview,
  // The Studio opens the address, the bar on the page sends a form.
  'GET /api/draft/disable': stopPreview,
  'POST /api/draft/disable': stopPreview,
}
for (const language of languageIds) {
  const prefix = language === defaultLanguage ? '' : `/${language}`
  routes[`GET ${prefix}/llms.txt`] = () => files.llms(language)
  // kit:blog
  routes[`GET ${prefix}/feed.xml`] = () => files.feed(language)
  // /kit:blog
}

const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })

/** Puts React into index.html. Plain HTML: nothing starts React in the browser. */
async function render(template: Template, language: string, head: ReactNode, body: ReactNode, status: number) {
  const parts: Record<string, string> = {
    '<html lang="en">': `<html lang="${language}">`,
    '<!--head-->': renderToString(head),
    '<!--body-->': renderToString(body),
  }
  const page = await template('index.html')
  return html(
    page.replace(/<html lang="en">|<!--(?:head|body)-->/g, (place) => parts[place]),
    status,
  )
}

async function page(request: Request, template: Template) {
  const draft = isPreview(request)
  const path = cleanPath(new URL(request.url).pathname)
  const language = languageOf(path)
  const [page, found] = await Promise.all([getPage(path, draft), getSite(language, draft)])
  const site = found ?? emptySite
  if (!page) {
    const moved = await getRedirect(path)
    if (moved) return new Response(null, { status: moved.permanent ? 308 : 307, headers: { location: moved.to } })
  }
  const count = page ? offersOn(page) : 0
  const offers = count ? await getOffers(language, count) : null
  return render(
    template,
    language,
    <Head page={page} site={site} language={language} />,
    <>
      <Shell site={site} language={language} translations={page?.translations} preview={draft}>
        {page ? <PageView page={page} offers={offers} /> : <NotFound language={language} />}
      </Shell>
      <Scripts language={language} />
    </>,
    page ? 200 : 404,
  )
}

async function answer(request: Request, template: Template) {
  const { pathname } = new URL(request.url)
  const route = routes[`${request.method === 'HEAD' ? 'GET' : request.method} ${pathname}`]
  if (route) return route(request)
  if (/^\/studio(?:\/|$)/.test(pathname))
    return html(
      projectId
        ? await template('studio.html')
        : '<p style="font: 1rem system-ui; padding: 3rem">Run “npm run setup” to connect a Sanity project.</p>',
    )
  return page(request, template)
}

/** Sanity does not answer. This page needs nothing from it. */
function failed(request: Request, template: Template, error: unknown) {
  console.error(error)
  const language = languageOf(new URL(request.url).pathname)
  const t = words(language)
  return render(
    template,
    language,
    <title>{t.errorTitle}</title>,
    <main className="wrap py-28">
      <h1 className="title-1">{t.errorTitle}</h1>
      {/* A form without an address opens the same page again. */}
      <form className="mt-8">
        <button type="submit" className="button">
          {t.retry}
        </button>
      </form>
    </main>,
    500,
  )
}

/** Answers every request. vite.config.ts calls it during development, src/server.ts on the server. */
export async function respond(request: Request, template: Template) {
  try {
    return withHeaders((await before(request)) ?? (await answer(request, template)))
  } catch (error) {
    return withHeaders(await failed(request, template, error))
  }
}
