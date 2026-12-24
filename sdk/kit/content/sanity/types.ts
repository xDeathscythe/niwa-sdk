// What the queries return. `npm test` runs every query against the seed content.
import type { PortableTextBlock } from '@portabletext/types'

export type Link = {
  _key?: string
  label?: string
  kind: 'page' | 'url' | 'email' | 'phone' | 'file'
  path?: string | null
  anchor?: string | null
  url?: string | null
  email?: string | null
  phone?: string | null
  file?: string | null
  newTab?: boolean | null
}
export type Picture = {
  _key?: string
  alt?: string | null
  crop?: { top: number; bottom: number; left: number; right: number } | null
  hotspot?: { x: number; y: number; width: number; height: number } | null
  asset?: { _id: string; url: string; width: number; height: number; preview?: string | null } | null
}
export type Media = {
  _key?: string
  kind: 'image' | 'mux' | 'rive' | 'lottie'
  loop?: boolean | null
  width?: number | null
  height?: number | null
  image?: Picture | null
  file?: string | null
  video?: { playbackId?: string; ratio?: string } | null
}
export type RichText = (PortableTextBlock | (Media & { _type: 'media' }))[]

type Base<T extends string, F> = { _key: string; _type: T; anchor?: string | null } & F
type Items<F> = ({ _key: string } & F)[]

export type ArticleCard = {
  _id: string
  title: string
  path: string
  excerpt: string
  publishedAt: string
  cover?: Picture | null
  category?: string | null
}

export type Section =
  | Base<'hero', { heading: string; text?: string; layout?: 'split' | 'cover' | 'text'; links?: Link[]; media?: Media }>
  | Base<'richTextSection', { heading?: string; body: RichText }>
  | Base<'mediaText', { heading: string; body: RichText; side?: 'left' | 'right'; links?: Link[]; media: Media }>
  | Base<'mediaSection', { media: Media; caption?: string; width?: 'wide' | 'full' }>
  | Base<'gallery', { heading?: string; items: Picture[] }>
  | Base<
      'cards',
      { heading: string; text?: string; items: Items<{ heading: string; text?: string; image?: Picture; link?: Link }> }
    >
  | Base<
      'quotes',
      { heading?: string; items: Items<{ quote: string; person: string; position?: string; image?: Picture }> }
    >
  | Base<'logos', { heading?: string; items: Picture[] }>
  | Base<'stats', { heading?: string; items: Items<{ value: string; label: string }> }>
  | Base<'questions', { heading: string; items: Items<{ question: string; body: RichText }> }>
  | Base<'callToAction', { heading: string; text?: string; links?: Link[] }>
  | Base<'contact', { heading: string; text?: string }>
  | Base<'latestArticles', { heading: string; count: number; articles: ArticleCard[] }>
  | Base<'offers', { heading: string; text?: string; count: number }>

export type Page = {
  _id: string
  _type: string
  _createdAt: string
  _updatedAt: string
  title: string
  path: string
  language: string
  serveMarkdown?: boolean | null
  seo?: { metaTitle?: string; metaDescription?: string; noIndex?: boolean; shareImage?: Picture } | null
  translations: { language: string; path: string }[]
  sections?: Section[] | null
  validFrom?: string
  body?: RichText
  text?: string
  excerpt?: string
  publishedAt?: string
  cover?: Picture | null
  category?: string | null
  author?: { name: string; url?: string; bio?: string; image?: Picture } | null
  index?: { title: string; path: string } | null
  articles?: ArticleCard[]
}

export type Site = {
  name: string
  metaDescription: string
  email?: string
  phone?: string
  address?: { street?: string; postalCode?: string; city?: string; country?: string }
  profiles?: string[]
  footerText?: string
  serveLlms?: boolean
  llms?: string
  logo?: Picture
  shareImage?: Picture
  headerLinks?: Link[]
  footerLinks?: Link[]
}

export type InventoryItem = {
  _id: string
  _type: string
  _updatedAt: string
  title: string
  path: string
  language: string
  publishedAt?: string
  serveMarkdown?: boolean | null
  noIndex: boolean
  excerpt?: string
  description?: string
  translations: { language: string; path: string }[]
}

export type Redirect = { from: string; to: string; permanent?: boolean }
