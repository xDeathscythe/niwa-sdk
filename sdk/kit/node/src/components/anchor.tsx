import type { AnchorHTMLAttributes } from 'react'

export function Anchor(props: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a {...props} />
}
