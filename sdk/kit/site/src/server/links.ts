import type { Link } from '../../sanity/types.ts'

/** The address of a link, or null when its page is not published. */
export function linkHref(link: Link | null | undefined): string | null {
  if (!link) return null
  switch (link.kind) {
    case 'url':
      return link.url && /^https?:\/\//i.test(link.url) ? link.url : null
    case 'email':
      return link.email ? `mailto:${link.email}` : null
    case 'phone':
      return link.phone ? `tel:${link.phone.replace(/[^\d+]/g, '')}` : null
    case 'file':
      return link.file ?? null
    default:
      return link.path ? link.path + (link.anchor ? `#${link.anchor}` : '') : null
  }
}
