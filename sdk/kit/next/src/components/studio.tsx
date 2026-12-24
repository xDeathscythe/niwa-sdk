'use client'

import dynamic from 'next/dynamic'

/** Only for the browser. The server bundle stays small, which matters on Cloudflare. */
export const Studio = dynamic(() => import('./studio-app.tsx'), { ssr: false })
