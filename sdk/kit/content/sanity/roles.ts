// What a document type is for. The Studio menu, the queries, the sitemap, the translation and the
// cache read this list, so a new type is described here once.
type Role = {
  /** Pages have their own address. `one` exists once per language, `shared` once for all languages. */
  kind: 'page' | 'one' | 'shared' | 'settings'
  title: string
  /** Has an address on the site. */
  routable?: boolean
}

export const roles: Record<string, Role> = {
  home: { kind: 'one', title: 'Homepage', routable: true },
  page: { kind: 'page', title: 'Pages', routable: true },
  // kit:blog
  blogIndex: { kind: 'one', title: 'Blog page', routable: true },
  article: { kind: 'page', title: 'Articles', routable: true },
  author: { kind: 'shared', title: 'Authors' },
  category: { kind: 'shared', title: 'Categories' },
  // /kit:blog
  legal: { kind: 'page', title: 'Legal pages', routable: true },
  site: { kind: 'one', title: 'Header, footer and site details' },
  redirect: { kind: 'settings', title: 'Redirects' },
  // kit:translate
  translationSettings: { kind: 'settings', title: 'Translation settings' },
  // /kit:translate
}

const names = (test: (role: Role) => boolean) => Object.keys(roles).filter((name) => test(roles[name]))

export const routableTypes = names((role) => role.routable === true)
/** One document per language. */
export const translatedTypes = names((role) => role.kind === 'page' || role.kind === 'one')
export const singletonTypes = names((role) => role.kind === 'one')
/** A change to any of these can change a page. */
export const contentTypes = names((role) => role.kind !== 'settings')
