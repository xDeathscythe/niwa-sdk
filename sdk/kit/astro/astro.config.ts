import { existsSync } from 'node:fs'
import node from '@astrojs/node'
import react from '@astrojs/react'
import vercel from '@astrojs/vercel'
import sanity from '@sanity/astro'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'

// The site reads its settings from process.env, the same way in development, in the build and on the server.
if (existsSync('.env')) process.loadEnvFile('.env')
const projectId = process.env.SANITY_PROJECT_ID ?? ''
const dataset = process.env.SANITY_DATASET ?? 'production'

export default defineConfig({
  // Pages are made on request from cached content (see src/server/load.ts), so a publish needs no build.
  output: 'server',
  trailingSlash: 'never',
  adapter: process.env.VERCEL ? vercel() : node({ mode: 'standalone' }),
  integrations: [
    react(),
    // The Studio needs a project: `npm run setup`.
    ...(projectId ? [sanity({ projectId, dataset, useCdn: false, studioBasePath: '/studio' })] : []),
  ],
  devToolbar: { enabled: false },
  // Astro compares the origin of a form with an address it does not know behind a proxy.
  // src/server/contact.ts compares it with the Host header instead, and the webhook is signed.
  security: { checkOrigin: false },
  vite: {
    plugins: [tailwindcss()],
    // Public values that the Studio needs in the browser.
    define: {
      'process.env.SANITY_PROJECT_ID': JSON.stringify(projectId),
      'process.env.SANITY_DATASET': JSON.stringify(dataset),
    },
  },
})
