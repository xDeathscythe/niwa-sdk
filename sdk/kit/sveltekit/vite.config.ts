import { existsSync } from 'node:fs'
import node from '@sveltejs/adapter-node'
import vercel from '@sveltejs/adapter-vercel'
import { sveltekit } from '@sveltejs/kit/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type UserConfig } from 'vite'

// The site reads its settings from process.env, the same way in development, in the build and on the server.
if (existsSync('.env')) process.loadEnvFile('.env')
const projectId = process.env.SANITY_PROJECT_ID ?? ''

// Public values that the Studio needs in the browser.
const define = {
  'process.env.SANITY_PROJECT_ID': JSON.stringify(projectId),
  'process.env.SANITY_DATASET': JSON.stringify(process.env.SANITY_DATASET ?? 'production'),
}

const site: UserConfig = {
  define,
  plugins: [
    tailwindcss(),
    sveltekit({
      adapter: process.env.VERCEL ? vercel() : node(),
      files: { assets: 'public' },
      // SvelteKit compares the origin of a form with an address it does not know behind a proxy.
      // src/server/contact.ts compares it with the Host header instead, and the webhook is signed.
      csrf: { trustedOrigins: ['*'] },
    }),
  ],
}

// `vite build --mode browser` makes /assets/elements.js and the others from src/client. No page starts Svelte
// in the browser, so SvelteKit has no build of its own for these files.
const browser: UserConfig = {
  define,
  base: '/assets/',
  publicDir: false,
  build: {
    outDir: 'public/assets',
    assetsDir: '',
    rolldownOptions: {
      // The Studio needs a project: `npm run setup`.
      input: ['elements', 'preview', ...(projectId ? ['studio'] : [])].map((name) => `src/client/${name}.ts`),
      output: { entryFileNames: '[name].js' },
    },
  },
}

export default defineConfig(({ mode }) => (mode === 'browser' ? browser : site))
