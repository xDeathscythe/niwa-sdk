import Link from 'next/link'
import type { AnchorHTMLAttributes } from 'react'

/** Pages of this site open without a reload. Everything else is an ordinary link. */
export function Anchor({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return href.startsWith('/') && !rest.target ? <Link href={href} {...rest} /> : <a href={href} {...rest} />
}
