import type { ReactNode } from 'react'
import { homePath, publicLanguages } from '../../sanity/languages.ts'
import type { Page, Site } from '../../sanity/types.ts'
import { words } from '../i18n/index.ts'
import { imageSource } from '../server/image.ts'
import { Anchor } from './anchor.tsx'
import { SiteLink } from './text.tsx'

type Props = { site: Site; language: string }

export function Header({ site, language }: Props) {
  const t = words(language)
  const logo = imageSource(site.logo)
  const links = (site.headerLinks ?? []).map((link) => (
    <li key={link._key}>
      <SiteLink value={link} className="nav-link" />
    </li>
  ))
  return (
    <header className="border-line border-b">
      <a href="#content" className="skip-link">
        {t.skip}
      </a>
      <div className="wrap flex min-h-18 items-center justify-between gap-6">
        <Anchor href={homePath(language)} className="font-display text-xl">
          {logo ? (
            <img src={logo.src} width={logo.width} height={logo.height} alt={site.name} className="h-8 w-auto" />
          ) : (
            site.name
          )}
        </Anchor>
        {links.length > 0 && (
          <nav aria-label={t.menu}>
            <ul className="hidden gap-7 md:flex">{links}</ul>
            {/* Opens and closes without JavaScript. */}
            <details className="menu md:hidden">
              <summary>{t.menu}</summary>
              <ul>{links}</ul>
            </details>
          </nav>
        )}
      </div>
    </header>
  )
}

/** Links to this page in the other languages. A page without a translation leads to that homepage. */
export function LanguageSwitcher({ language, translations }: { language: string; translations: Page['translations'] }) {
  if (publicLanguages.length === 1) return null
  return (
    <nav aria-label={words(language).language}>
      <ul className="flex flex-wrap gap-5">
        {publicLanguages.map(({ id, title }) => (
          <li key={id}>
            <a
              href={translations.find((item) => item.language === id)?.path ?? homePath(id)}
              lang={id}
              hrefLang={id}
              aria-current={id === language ? 'true' : undefined}
              className="nav-link"
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** The Studio stores a country code, and the reader sees its name. */
const countryName = (code: string | undefined, language: string) =>
  code && /^[A-Z]{2}$/.test(code) ? new Intl.DisplayNames([language], { type: 'region' }).of(code) : code

export function Footer({ site, language, switcher }: Props & { switcher?: ReactNode }) {
  const { street, postalCode, city, country } = site.address ?? {}
  const address = [street, [postalCode, city].filter(Boolean).join(' '), countryName(country, language)]
  return (
    <footer className="border-line mt-24 border-t">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_auto]">
        <div className="text-soft space-y-3">
          <p className="font-display text-ink text-xl">{site.name}</p>
          {address.some(Boolean) && <address className="not-italic">{address.filter(Boolean).join(', ')}</address>}
          {site.email && (
            <p>
              <a href={`mailto:${site.email}`} className="text-link">
                {site.email}
              </a>
            </p>
          )}
          {site.phone && (
            <p>
              <a href={`tel:${site.phone.replace(/[^\d+]/g, '')}`} className="text-link">
                {site.phone}
              </a>
            </p>
          )}
          {site.footerText && <p>{site.footerText}</p>}
        </div>
        <ul className="space-y-2">
          {(site.footerLinks ?? []).map((link) => (
            <li key={link._key}>
              <SiteLink value={link} className="nav-link" />
            </li>
          ))}
        </ul>
        {switcher}
      </div>
    </footer>
  )
}

export function NotFound({ language }: { language: string }) {
  const t = words(language)
  return (
    <div className="wrap py-28">
      <h1 className="title-1">{t.notFoundTitle}</h1>
      <p className="lead mt-5">{t.notFoundText}</p>
      <p className="mt-8">
        <Anchor href={homePath(language)} className="button">
          {t.goHome}
        </Anchor>
      </p>
    </div>
  )
}

export function PreviewBar({ language }: { language: string }) {
  const t = words(language)
  return (
    <form action="/api/draft/disable" method="post" className="preview-bar">
      {t.previewing} <button type="submit">{t.stopPreview}</button>
    </form>
  )
}
