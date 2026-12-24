import type { ArticleCard, Page } from '../../sanity/types.ts'
import { formatDate, words } from '../i18n/index.ts'
import { Anchor } from './anchor.tsx'
import { Picture } from './media.tsx'
import { RichText } from './text.tsx'

// The cover keeps its name on both pages, so the browser moves it from the list to the article.
const coverName = (id: string) => `cover-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`

export function ArticleList({ articles, language }: { articles: ArticleCard[]; language: string }) {
  if (!articles.length) return <p className="text-soft">{words(language).noArticles}</p>
  return (
    <ul className="grid gap-x-8 gap-y-12 md:grid-cols-3">
      {articles.map((article) => (
        <li key={article._id}>
          <Anchor href={article.path} className="group block">
            <Picture
              value={article.cover}
              ratio={3 / 2}
              sizes="(min-width: 48rem) 33vw, 100vw"
              className="mb-4 w-full rounded"
              transition={coverName(article._id)}
            />
            <h3 className="title-3 group-hover:underline">{article.title}</h3>
          </Anchor>
          <p className="text-soft mt-2">{article.excerpt}</p>
          <p className="text-soft mt-3 text-sm">
            <time dateTime={article.publishedAt}>{formatDate(article.publishedAt, language)}</time>
            {article.category && `, ${article.category}`}
          </p>
        </li>
      ))}
    </ul>
  )
}

export function BlogIndex({ page }: { page: Page }) {
  return (
    <div className="wrap py-16 md:py-24">
      <h1 className="title-1">{page.title}</h1>
      {page.text && <p className="lead mt-5 max-w-2xl">{page.text}</p>}
      <div className="mt-14">
        <ArticleList articles={page.articles ?? []} language={page.language} />
      </div>
    </div>
  )
}

export function Article({ page }: { page: Page }) {
  const t = words(page.language)
  return (
    <article className="wrap py-14 md:py-20">
      {page.index && (
        <p className="mb-8">
          <Anchor href={page.index.path} className="text-link">
            {page.index.title}
          </Anchor>
        </p>
      )}
      <header className="max-w-3xl">
        <h1 className="title-1">{page.title}</h1>
        <p className="lead mt-6">{page.excerpt}</p>
        <p className="text-soft mt-6">
          {page.author && `${t.by} ${page.author.name}, `}
          {page.publishedAt && <time dateTime={page.publishedAt}>{formatDate(page.publishedAt, page.language)}</time>}
        </p>
      </header>
      <Picture value={page.cover} ratio={2} first className="my-12 w-full rounded" transition={coverName(page._id)} />
      <RichText value={page.body} />
      {page.author?.bio && (
        <footer className="border-line mt-16 flex max-w-2xl items-start gap-5 border-t pt-8">
          <Picture value={page.author.image} ratio={1} sizes="4rem" className="size-16 rounded-full" />
          <div>
            <p>
              {page.author.url ? (
                <a href={page.author.url} className="text-link">
                  {page.author.name}
                </a>
              ) : (
                page.author.name
              )}
            </p>
            <p className="text-soft mt-1">{page.author.bio}</p>
          </div>
        </footer>
      )}
    </article>
  )
}
