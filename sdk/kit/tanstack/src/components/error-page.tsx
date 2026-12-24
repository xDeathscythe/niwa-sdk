import { type ErrorComponentProps, useLocation } from '@tanstack/react-router'
import { languageOf } from '../../sanity/languages.ts'
import { words } from '../i18n/index.ts'

/** Sanity does not answer. The page needs nothing from it. */
export function ErrorPage({ error }: ErrorComponentProps) {
  // This runs on the server, and TanStack Router does not write the error to the log.
  console.error(error)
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
