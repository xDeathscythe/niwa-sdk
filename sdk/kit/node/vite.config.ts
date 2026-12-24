import { existsSync } from 'node:fs'
import devServer from '@hono/vite-dev-server'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The site reads its settings from process.env, the same way in development, in the build and on the server.
if (existsSync('.env')) process.loadEnvFile('.env')
const projectId = process.env.SANITY_PROJECT_ID ?? ''
const dataset = process.env.SANITY_DATASET ?? 'production'

export default defineConfig(({ command }) => ({
  plugins: [
    tailwindcss(),
    // Addresses of source files belong to Vite, everything else to Hono.
    devServer({ entry: 'src/app.tsx', exclude: [/^\/(?:@|(?:src|sanity|node_modules)\/|sanity\.config\.ts)/] }),
    {
      // Components exist only on the server, where Vite has no page to reload by itself.
      name: 'reload-pages',
      hotUpdate({ modules, server }) {
        if (this.environment.name === 'ssr' && modules.length)
          server.environments.client.hot.send({ type: 'full-reload' })
      },
    },
  ],
  environments: {
    client: {
      // Public values that the Studio needs in the browser.
      define: {
        'process.env.SANITY_PROJECT_ID': JSON.stringify(projectId),
        'process.env.SANITY_DATASET': JSON.stringify(dataset),
      },
      build: {
        outDir: 'dist/client',
        manifest: true,
        rolldownOptions: {
          input: [
            'src/styles.css',
            'src/client/elements.ts',
            'src/client/preview.ts',
            // The Studio needs a project: `npm run setup`.
            ...(projectId ? ['src/client/studio.ts'] : []),
          ],
        },
      },
    },
    ssr: {
      // One file with every package in it, so NODE_ENV is fixed in React as well.
      ...(command === 'build' && {
        define: { 'process.env.NODE_ENV': '"production"' },
        resolve: { noExternal: true },
      }),
      build: { outDir: 'dist/server', copyPublicDir: false, rolldownOptions: { input: 'src/server.ts' } },
    },
  },
}))
