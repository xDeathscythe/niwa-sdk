import { createRootRoute, HeadContent, rootRouteId, useLocation, useRouter } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { languageOf } from '../../sanity/languages.ts'
// Development takes the styles from here, a build takes them from src/client.ts.
import '../styles.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: 'utf-8' }, { name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    links: [{ rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' }],
  }),
  shellComponent: Document,
})

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang={languageOf(useLocation().pathname)}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <BrowserCode />
      </body>
    </html>
  )
}

/** src/client.ts. <Scripts /> would also send the content of the page a second time, for a React that never starts. */
function BrowserCode() {
  const scripts = useRouter().ssr?.manifest?.routes[rootRouteId]?.scripts ?? []
  return scripts.map(({ attrs, children }) => (
    <script key={attrs?.src ?? children} {...attrs}>
      {children}
    </script>
  ))
}
