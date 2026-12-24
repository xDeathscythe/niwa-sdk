import type { NextConfig } from 'next'
import { securityHeaders } from './src/server/gate.ts'

const config: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  // Public values that the Studio needs in the browser.
  env: {
    SANITY_PROJECT_ID: process.env.SANITY_PROJECT_ID ?? '',
    SANITY_DATASET: process.env.SANITY_DATASET ?? 'production',
  },
  // The seed is read from disk until a Sanity project is connected.
  outputFileTracingIncludes: process.env.SANITY_PROJECT_ID ? {} : { '/**': ['./sanity/seed/*', './public/seed/*'] },
  headers: async () => [
    { source: '/:path*', headers: Object.entries(securityHeaders).map(([key, value]) => ({ key, value })) },
  ],
  // Shows in the terminal where each answer came from while you develop.
  logging: { fetches: { fullUrl: false } },
}

export default config
