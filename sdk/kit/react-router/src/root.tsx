import type { ReactNode } from 'react'
import { Links, Meta, Outlet, useLocation } from 'react-router'
import { languageOf } from '../sanity/languages.ts'
import type { Route } from './+types/root'
import { words } from './i18n/index.ts'
import { before, withHeaders } from './server/before.ts'
import './styles.css'

/** Runs around every route: password, language, Markdown and the headers of every answer. */
export const middleware: Route.MiddlewareFunction[] = [
  async ({ request }, next) => withHeaders((await before(request)) ?? (await next())),
]

export const links: Route.LinksFunction = () => [{ rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' }]

/** There is no <Scripts /> of React Router on purpose: pages are finished HTML (see AGENTS.md). */
export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <html lang={languageOf(pathname)}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>{children}</body>
    </html>
  )
}

export default function App() {
  return <Outlet />
}

/** Sanity does not answer. The page needs nothing from it. */
export function ErrorBoundary() {
  const t = words(languageOf(useLocation().pathname))
  return (
    <main className="wrap py-28">
      <title>{t.errorTitle}</title>
      <meta name="robots" content="noindex, nofollow" />
      <h1 className="title-1">{t.errorTitle}</h1>
      {/* A form without an address opens the same page again. */}
      <form className="mt-8">
        <button type="submit" className="button">
          {t.retry}
        </button>
      </form>
    </main>
  )
}
