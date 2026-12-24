import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
import { publicValues } from './src/client/values.ts'

if (existsSync('.env')) process.loadEnvFile('.env')

// Makes /assets/elements.js and the others from src/client. No page starts Vue in the browser, so Nuxt has
// no build of its own for these files.
export default defineConfig({
  define: publicValues(),
  base: '/assets/',
  publicDir: false,
  build: {
    outDir: 'public/assets',
    assetsDir: '',
    rolldownOptions: {
      // The Studio needs a project: `npm run setup`.
      input: ['elements', 'preview', ...(process.env.SANITY_PROJECT_ID ? ['studio'] : [])].map(
        (name) => `src/client/${name}.ts`,
      ),
      output: { entryFileNames: '[name].js' },
    },
  },
})
