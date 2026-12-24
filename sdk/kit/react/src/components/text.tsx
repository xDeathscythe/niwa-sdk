import { PortableText, type PortableTextComponents } from '@portabletext/react'
import type { ReactNode } from 'react'
import type { Link as LinkValue, Media as MediaValue, RichText as RichTextValue } from '../../sanity/types.ts'
import { linkHref } from '../server/links.ts'
import { Anchor } from './anchor.tsx'
import { Media } from './media.tsx'

/** Every kind of link from the Studio. Without a published target only the label stays. */
export function SiteLink({
  value,
  className,
  children,
}: {
  value: LinkValue | null | undefined
  className?: string
  children?: ReactNode
}) {
  const href = linkHref(value)
  const label = children ?? value?.label
  if (!href) return className ? null : label
  const outside = value?.newTab === true
  return (
    <Anchor href={href} className={className} {...(outside && { target: '_blank', rel: 'noopener' })}>
      {label}
    </Anchor>
  )
}

export function Buttons({ value }: { value: LinkValue[] | null | undefined }) {
  if (!value?.length) return null
  return (
    <p className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
      {value.map((link, index) => (
        <SiteLink key={link._key} value={link} className={index === 0 ? 'button' : 'text-link'} />
      ))}
    </p>
  )
}

const components: PortableTextComponents = {
  types: {
    media: ({ value }) => (
      <Media value={value as MediaValue} sizes="(min-width: 48rem) 42rem, 100vw" className="my-8 w-full rounded" />
    ),
  },
  marks: {
    textLink: ({ value, children }) => <SiteLink value={value as LinkValue}>{children}</SiteLink>,
  },
}

export function RichText({ value, className = '' }: { value: RichTextValue | null | undefined; className?: string }) {
  if (!value?.length) return null
  return (
    <div className={`prose ${className}`}>
      <PortableText value={value as never} components={components} />
    </div>
  )
}
