import { everyLanguage, linkQuery, localized, pictureQuery, richTextQuery } from './fragments.ts'
import { routableTypes } from './roles.ts'
import { sectionsQuery } from './sections.ts'

const routable = `_type in ${JSON.stringify(routableTypes)} && defined(path)`
// An article with a future date is not public yet, wherever pages are listed or opened.
const released = '(!defined(publishedAt) || publishedAt <= now())'
const seo = `seo{metaTitle, metaDescription, noIndex, shareImage${pictureQuery}}`
const translations = `"translations": *[_id in ${everyLanguage('^._id')} && defined(path) && ${released}]{language, path}`

// kit:blog
const articleCard = `{_id, title, path, excerpt, publishedAt, cover${pictureQuery}, "category": category->{"label": ${localized('label')}}.label}`
// /kit:blog

/** One page by its address. $preview also opens an article with a future date. */
export const pageQuery = `*[${routable} && path == $path && language == $language && ($preview || ${released})][0]{
  _id, _type, _createdAt, _updatedAt, title, path, language, serveMarkdown, ${seo}, ${translations},
  _type in ["home", "page"] => {sections[]${sectionsQuery}},
  _type == "legal" => {validFrom, body${richTextQuery}},
  ${
    // kit:blog
    `_type == "blogIndex" => {text, "articles": *[_type == "article" && language == $language && ${released}]
      | order(publishedAt desc)[0...200]${articleCard}},
    _type == "article" => {excerpt, publishedAt, cover${pictureQuery}, body${richTextQuery},
      "category": category->{"label": ${localized('label')}}.label,
      "author": author->{name, url, "bio": ${localized('bio')}, image${pictureQuery}},
      "index": *[_type == "blogIndex" && language == $language][0]{title, path}},` +
    // /kit:blog
    ''
  }
}`

/** Header, footer and business details. Falls back to the default language. */
export const siteQuery = `coalesce(*[_type == "site" && language == $language][0], *[_id == "site"][0]){
  name, metaDescription, email, phone, address, profiles, footerText, serveLlms, llms,
  logo${pictureQuery}, shareImage${pictureQuery}, headerLinks[]${linkQuery}, footerLinks[]${linkQuery}}`

/** Every public page. The sitemap, llms.txt, the feed and the build read this. */
export const inventoryQuery = `*[${routable} && language in $languages && ${released}] | order(path asc){
  _id, _type, _updatedAt, title, path, language, publishedAt, serveMarkdown, excerpt,
  "noIndex": seo.noIndex == true, "description": coalesce(seo.metaDescription, excerpt), ${translations}}`

export const redirectsQuery = '*[_type == "redirect"]{from, to, permanent}'
