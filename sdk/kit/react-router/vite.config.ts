import { existsSync } from 'node:fs'
import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The site reads its settings from process.env, the same way in development, in the build and on the server.
if (existsSync('.env')) process.loadEnvFile('.env')
const projectId = process.env.SANITY_PROJECT_ID ?? ''

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    {
      // React Router updates components in the browser. Here they run only on the server, so the page loads again.
      name: 'reload-pages',
      hotUpdate({ modules, server }) {
        if (this.environment.name === 'ssr' && modules.length)
          server.environments.client.hot.send({ type: 'full-reload' })
      },
    },
  ],
  // src/entry.client.ts loads the Studio only with a project.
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
