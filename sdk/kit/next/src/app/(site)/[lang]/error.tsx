'use client'

import { useParams } from 'next/navigation'
import { words } from '../../../i18n/index.ts'

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = words(String(useParams().lang))
  return (
    <main className="wrap py-28">
      <h1 className="title-1">{t.errorTitle}</h1>
      <p className="mt-8">
        <button type="button" className="button" onClick={reset}>
          {t.retry}
        </button>
      </p>
    </main>
  )
}
