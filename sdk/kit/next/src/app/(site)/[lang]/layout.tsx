import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { defaultLanguage, languageIds } from '../../../../sanity/languages.ts'
import { Elements } from '../../../components/elements.tsx'
import { Scripts } from '../../../components/shell.tsx'
import { origin } from '../../../server/site-url.ts'
import '../../../styles.css'

export const metadata: Metadata = { metadataBase: new URL(origin), icons: '/icon.svg' }

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params
  // A missing file such as /favicon.ico also arrives here, with its name in the place of the language.
  const language = languageIds.includes(lang) ? lang : defaultLanguage
  return (
    <html lang={language}>
      <body>
        {children}
        <Elements />
        <Scripts language={language} />
      </body>
    </html>
  )
}
