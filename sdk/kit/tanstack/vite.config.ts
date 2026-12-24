import { existsSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

// The site reads its settings from process.env, the same way in development, in the build and on the server.
if (existsSync('.env')) process.loadEnvFile('.env')
const projectId = process.env.SANITY_PROJECT_ID ?? ''

export default defineConfig({
  plugins: [
    tailwindcss(),
    {
      // Components run only on the server, where Vite has no page to reload by itself.
      // This stands before nitro(), which hides the changed files from the plugins after it.
      name: 'reload-pages',
      hotUpdate({ modules, server }) {
        if (this.environment.name === 'ssr' && modules.length)
          server.environments.client.hot.send({ type: 'full-reload' })
      },
    },
    tanstackStart(),
    nitro(),
    // TanStack Start asks for it during development.
    react(),
  ],
  // src/client.ts loads the Studio only with a project.
  define: { 'import.meta.env.STUDIO': JSON.stringify(Boolean(projectId)) },
  environments: {
    client: {
      // Public values that the Studio needs in the browser.
      define: {
        'process.env.SANITY_PROJECT_ID': JSON.stringify(projectId),
        'process.env.SANITY_DATASET': JSON.stringify(process.env.SANITY_DATASET ?? 'production'),
      },
    },
  },
})
