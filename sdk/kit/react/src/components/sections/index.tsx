// One component for every section in sanity/sections.ts, under the same name.
import type { ReactNode } from 'react'
import type { Section } from '../../../sanity/types.ts'
import { words } from '../../i18n/index.ts'
import type { Offer } from '../../server/niwa.ts'
// kit:blog
import { ArticleList } from '../article.tsx'
// /kit:blog
import { ContactForm } from '../contact-form.tsx'
import { Media, Picture } from '../media.tsx'
import { Buttons, RichText, SiteLink } from '../text.tsx'

type Context = { language: string; path: string; first: boolean; offers: Offer[] | null }
type Props<T extends Section['_type']> = Extract<Section, { _type: T }> & Context
type Components = { [T in Section['_type']]?: (props: Props<T>) => ReactNode }

function Hero({ heading, text, links, media, layout = 'split' }: Props<'hero'>) {
  const copy = (
    <div className={layout === 'text' ? 'max-w-4xl' : 'max-w-2xl'}>
      <h1 className="title-1">{heading}</h1>
      {text && <p className="lead mt-6">{text}</p>}
      <Buttons value={links} />
    </div>
  )
  if (layout === 'text' || !media) return <div className="wrap pt-20 pb-10 md:pt-28">{copy}</div>
  if (layout === 'cover')
    return (
      <div>
        <div className="wrap pt-16 pb-12 md:pt-24">{copy}</div>
        <Media value={media} ratio={21 / 9} first className="w-full" />
      </div>
    )
  return (
    <div className="wrap grid items-center gap-12 pt-14 md:grid-cols-[1.1fr_1fr] md:pt-20">
      {copy}
      <Media value={media} ratio={4 / 5} first sizes="(min-width: 48rem) 45vw, 100vw" className="w-full rounded" />
    </div>
  )
}

const Heading = ({ children, text }: { children?: ReactNode; text?: string }) =>
  children ? (
    <div className="mb-10 max-w-2xl">
      <h2 className="title-2">{children}</h2>
      {text && <p className="lead mt-4">{text}</p>}
    </div>
  ) : null

export const components: Components = {
  hero: Hero,
  richTextSection: ({ heading, body }) => (
    <div className="wrap">
      <Heading>{heading}</Heading>
      <RichText value={body} />
    </div>
  ),
  mediaText: ({ heading, body, links, media, side }) => (
    <div className="wrap grid items-center gap-12 md:grid-cols-2">
      <div className={side === 'left' ? 'md:order-last' : ''}>
        <h2 className="title-2">{heading}</h2>
        <RichText value={body} className="mt-5" />
        <Buttons value={links} />
      </div>
      <Media value={media} ratio={4 / 3} sizes="(min-width: 48rem) 50vw, 100vw" className="w-full rounded" />
    </div>
  ),
  mediaSection: ({ media, caption, width }) => (
    <figure className={width === 'full' ? '' : 'wrap'}>
      <Media value={media} className="w-full" />
      {caption && (
        <figcaption className={`text-soft mt-3 text-sm ${width === 'full' ? 'wrap' : ''}`}>{caption}</figcaption>
      )}
    </figure>
  ),
  gallery: ({ heading, items }) => (
    <div className="wrap">
      <Heading>{heading}</Heading>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {items.map((item) => (
          <li key={item._key}>
            <Picture value={item} ratio={1} sizes="(min-width: 48rem) 33vw, 50vw" className="w-full rounded" />
          </li>
        ))}
      </ul>
    </div>
  ),
  cards: ({ heading, text, items }) => (
    <div className="wrap">
      <Heading text={text}>{heading}</Heading>
      <ul className="grid gap-x-8 gap-y-12 md:grid-cols-3">
        {items.map((item) => (
          <li key={item._key} className="border-ink border-t pt-5">
            <Picture
              value={item.image}
              ratio={3 / 2}
              sizes="(min-width: 48rem) 33vw, 100vw"
              className="mb-5 w-full rounded"
            />
            <h3 className="title-3">{item.heading}</h3>
            {item.text && <p className="text-soft mt-2">{item.text}</p>}
            {item.link && (
              <p className="mt-4">
                <SiteLink value={item.link} className="text-link" />
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  ),
  quotes: ({ heading, items }) => (
    <div className="wrap">
      <Heading>{heading}</Heading>
      <div className={`grid gap-10 ${items.length > 1 ? 'md:grid-cols-2' : ''}`}>
        {items.map((item) => (
          <figure key={item._key}>
            <blockquote className="font-display text-2xl leading-snug">{item.quote}</blockquote>
            <figcaption className="text-soft mt-5 flex items-center gap-3">
              <Picture value={item.image} ratio={1} sizes="3rem" className="size-12 rounded-full" />
              <span>
                <span className="text-ink block">{item.person}</span>
                {item.position}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  ),
  logos: ({ heading, items }) => (
    <div className="wrap">
      {heading && <h2 className="text-soft mb-8">{heading}</h2>}
      <ul className="flex flex-wrap items-center gap-x-12 gap-y-8">
        {items.map((item) => (
          <li key={item._key}>
            <Picture value={item} sizes="10rem" className="h-9 w-auto" />
          </li>
        ))}
      </ul>
    </div>
  ),
  stats: ({ heading, items }) => (
    <div className="wrap">
      <Heading>{heading}</Heading>
      <dl className="grid grid-cols-2 gap-8 md:grid-cols-4">
        {items.map((item) => (
          <div key={item._key} className="flex flex-col-reverse justify-end">
            <dt className="text-soft mt-1">{item.label}</dt>
            <dd className="font-display text-5xl">{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  ),
  questions: ({ heading, items }) => (
    <div className="wrap grid gap-10 md:grid-cols-[1fr_1.6fr]">
      <h2 className="title-2">{heading}</h2>
      <div className="border-line border-t">
        {items.map((item) => (
          <details key={item._key} className="question border-line border-b">
            <summary>
              <h3 className="title-3">{item.question}</h3>
            </summary>
            <RichText value={item.body} className="pb-6" />
          </details>
        ))}
      </div>
    </div>
  ),
  callToAction: ({ heading, text, links }) => (
    <div className="wrap">
      <div className="bg-ink text-paper rounded px-8 py-14 md:px-14">
        <h2 className="title-2 max-w-2xl">{heading}</h2>
        {text && <p className="mt-4 max-w-xl text-lg opacity-85">{text}</p>}
        <Buttons value={links} />
      </div>
    </div>
  ),
  contact: ({ heading, text, language, path }) => (
    <div className="wrap grid gap-10 md:grid-cols-[1fr_1.3fr]">
      <div>
        <h2 className="title-2">{heading}</h2>
        {text && <p className="lead mt-4">{text}</p>}
      </div>
      <ContactForm language={language} path={path} />
    </div>
  ),
  // kit:blog
  latestArticles: ({ heading, count, articles, language }) =>
    articles.length ? (
      <div className="wrap">
        <Heading>{heading}</Heading>
        <ArticleList articles={articles.slice(0, count)} language={language} />
      </div>
    ) : null,
  // /kit:blog
  // kit:niwa
  offers: ({ heading, text, language, offers, count }) => (
    <div className="wrap">
      <Heading text={text}>{heading}</Heading>
      {offers?.length ? (
        <ul className="grid gap-8 md:grid-cols-3">
          {offers.slice(0, count).map((offer) => (
            <li key={offer.id}>
              <a href={offer.url} className="group block">
                {offer.image && (
                  <img
                    src={offer.image}
                    alt={offer.alt}
                    loading="lazy"
                    className="mb-4 aspect-4/3 w-full rounded object-cover"
                  />
                )}
                <h3 className="title-3 group-hover:underline">{offer.title}</h3>
                <p className="text-soft mt-1">{offer.price}</p>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-soft">{words(language).offersUnavailable}</p>
      )}
    </div>
  ),
  // /kit:niwa
}

export function Sections({
  sections,
  ...context
}: { sections: Section[] | null | undefined } & Omit<Context, 'first'>) {
  return (sections ?? []).map((section, index) => {
    const Component = components[section._type] as ((props: Section & Context) => ReactNode) | undefined
    if (!Component) return null
    return (
      <section
        key={section._key}
        id={section.anchor ?? undefined}
        className={section._type === 'hero' ? '' : 'mt-20 md:mt-28'}
      >
        <Component {...section} {...context} first={index === 0} />
      </section>
    )
  })
}
