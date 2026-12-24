import type { ReactNode } from 'react'
import type { Page, Site } from '../../sanity/types.ts'
import { niwaScript } from '../server/niwa.ts'
import { Footer, Header, LanguageSwitcher, PreviewBar } from './layout.tsx'

type Props = {
  site: Site
  language: string
  translations?: Page['translations']
  preview?: boolean
  children: ReactNode
}

/** Header, content and footer around every page, the "not found" page included. */
export function Shell({ site, language, translations = [], preview, children }: Props) {
  return (
    <>
      <Header site={site} language={language} />
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <Footer
        site={site}
        language={language}
        switcher={<LanguageSwitcher language={language} translations={translations} />}
      />
      {preview && <PreviewBar language={language} />}
    </>
  )
}

export function Scripts({ language }: { language: string }) {
  return (
    <>
      {/* kit:niwa */}
      {niwaScript && <script defer src={niwaScript.src} data-store={niwaScript.store} data-locale={language} />}
      {/* /kit:niwa */}
      {/* Vercel Web Analytics counts visits without cookies. Turn it on in the project settings of Vercel. */}
      {process.env.VERCEL && <script defer src="/_vercel/insights/script.js" />}
    </>
  )
}

/** Shown when the site document is not published yet. */
export const emptySite: Site = { name: 'Website', metaDescription: '' }
