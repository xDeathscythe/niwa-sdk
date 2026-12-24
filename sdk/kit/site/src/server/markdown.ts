// Turns a page into Markdown. It reads field names, not section types, so a new section that uses
// the field factories appears here without a change.
import type { Link, Media, Page, Picture, RichText, Site } from '../../sanity/types.ts'
import { formatDate, words } from '../i18n/index.ts'
import { linkHref } from './links.ts'
import { absolute, origin } from './site-url.ts'

type Fields = Record<string, unknown>
type Span = { _type: string; text?: string; marks?: string[] }
type Block = {
  _type: string
  style?: string
  listItem?: string
  level?: number
  children?: Span[]
  markDefs?: (Link & { _key: string })[]
}

const escapeText = (text: string) => text.replace(/([\\`*_[\]<>])/g, '\\$1')
const line = (text: string) => escapeText(text.replace(/\s+/g, ' ').trim())
const full = (href: string) => new URL(href, `${origin}/`).href

const markdownLink = (link: Link, label = link.label) => {
  const href = linkHref(link)
  return href && label ? `[${line(label)}](${full(href)})` : ''
}
const image = (picture: Picture | null | undefined) =>
  picture?.asset && picture.alt ? `![${line(picture.alt)}](${full(picture.asset.url)})` : ''

function spans(block: Block) {
  return (block.children ?? [])
    .map(({ text = '', marks = [] }) => {
      if (!text.trim()) return text
      const [, before, core, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) as RegExpExecArray
      let result = marks.includes('code') ? `\`${core.replaceAll('`', "'")}\`` : escapeText(core)
      if (marks.includes('strong')) result = `**${result}**`
      if (marks.includes('em')) result = `*${result}*`
      const link = block.markDefs?.find((mark) => marks.includes(mark._key))
      const href = link && linkHref(link)
      if (href) result = `[${result}](${full(href)})`
      return before + result + after
    })
    .join('')
    .replace(/\n/g, '  \n')
}

/** Rich text as Markdown. `level` moves headings down when the text sits under another heading. */
export function richText(value: RichText | null | undefined, level = 0) {
  const lines: string[] = []
  let number = 0
  let list = ''
  for (const item of (value ?? []) as (Block | (Media & { _type: 'media' }))[]) {
    if (item._type === 'media') {
      const picture = image((item as Media).image)
      if (picture) lines.push(picture)
      number = 0
      list = ''
      continue
    }
    const block = item as Block
    const text = spans(block)
    if (block.listItem) {
      number = block.listItem === 'number' ? number + 1 : 0
      const marker = block.listItem === 'number' ? `${number}.` : '-'
      const level = block.level ?? 1
      const row = `${'  '.repeat(level - 1)}${marker} ${text}`
      // Bullets and numbers on the first level are two lists.
      if (list && (level > 1 || list === block.listItem)) lines[lines.length - 1] += `\n${row}`
      else lines.push(row)
      if (level === 1 || !list) list = block.listItem
      continue
    }
    list = ''
    number = 0
    if (!text.trim()) continue
    const heading = /^h(\d)$/.exec(block.style ?? '')
    if (heading) lines.push(`${'#'.repeat(Math.min(6, Number(heading[1]) + level))} ${text}`)
    else lines.push(block.style === 'blockquote' ? `> ${text.replaceAll('\n', '\n> ')}` : text)
  }
  return lines.join('\n\n')
}

export const plainText = (value: RichText | null | undefined) =>
  ((value ?? []) as Block[])
    .map((block) => (block.children ?? []).map((span) => span.text ?? '').join(''))
    .filter(Boolean)
    .join('\n')

/** One section or item, from the names of its fields. */
function fields(value: Fields, level: number): string {
  const parts: string[] = []
  const text = (name: string) => (typeof value[name] === 'string' ? (value[name] as string) : '')
  const title = text('heading') || text('question')
  if (title) parts.push(`${'#'.repeat(level)} ${line(title)}`)
  if (text('value')) parts.push(`**${line(text('value'))}** ${line(text('label'))}`)
  if (text('quote')) {
    const person = [text('person'), text('position')].filter(Boolean).map(line).join(', ')
    parts.push(`> ${line(text('quote'))}${person ? `\n>\n> ${person}` : ''}`)
  }
  if (text('text')) parts.push(line(text('text')))
  if (text('excerpt')) parts.push(line(text('excerpt')))
  if (value.asset) parts.push(image(value as Picture))
  if (value.image) parts.push(image(value.image as Picture))
  if (value.media) parts.push(image((value.media as Media).image))
  if (text('caption')) parts.push(line(text('caption')))
  if (Array.isArray(value.body)) parts.push(richText(value.body as RichText, level - 1))
  if (Array.isArray(value.links))
    parts.push(
      (value.links as Link[])
        .map((link) => markdownLink(link))
        .filter(Boolean)
        .join(' · '),
    )
  if (value.link) parts.push(markdownLink(value.link as Link))
  if (Array.isArray(value.items))
    parts.push(...(value.items as Fields[]).map((item) => fields(item, title ? level + 1 : level)))
  if (Array.isArray(value.articles)) parts.push(articleList(value.articles as Page[]))
  return parts.filter(Boolean).join('\n\n')
}

const articleList = (articles: Pick<Page, 'title' | 'path' | 'excerpt'>[]) =>
  articles
    .map(({ title, path, excerpt }) => `- [${line(title)}](${absolute(path)})${excerpt ? `: ${line(excerpt)}` : ''}`)
    .join('\n')

export function pageMarkdown(page: Page, site: Site) {
  const t = words(page.language)
  const about = page.seo?.metaDescription || page.excerpt || page.text
  const facts = [
    page.author && `${t.by} ${line(page.author.name)}`,
    page.publishedAt && formatDate(page.publishedAt, page.language),
    page.validFrom && `${t.validFrom} ${formatDate(page.validFrom, page.language)}`,
  ].filter(Boolean)
  return `${[
    `# ${line(page.title)}`,
    about && `> ${line(about)}`,
    facts.join(' · '),
    ...(page.sections ?? []).map((section) => fields(section as unknown as Fields, 2)),
    richText(page.body),
    page.articles && articleList(page.articles),
    `---\n\n${line(site.name)}: ${absolute(page.path)}`,
  ]
    .filter(Boolean)
    .join('\n\n')}\n`
}
