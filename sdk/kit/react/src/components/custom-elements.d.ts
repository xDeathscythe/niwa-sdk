// The two custom elements of src/client/elements.ts, for JSX.
import type { DetailedHTMLProps, HTMLAttributes } from 'react'

type Custom<Extra = object> = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & Extra

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'site-form': Custom
      'site-media': Custom<{ kind: string; src: string; loop?: string; label?: string }>
    }
  }
}
