import { existsSync, readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import { toNodeHandler } from 'srvx/node'
import { defineConfig, type Plugin } from 'vite'

// The site reads its settings from process.env, the same way in development, in the build and on the server.
if (existsSync('.env')) process.loadEnvFile('.env')
const projectId = process.env.SANITY_PROJECT_ID ?? ''
const dataset = process.env.SANITY_DATASET ?? 'production'

/** Makes the pages during development. The built site does the same in src/server.ts. */
const pages: Plugin = {
  name: 'pages',
  configureServer(server) {
    const answer = toNodeHandler(async (request) => {
      const { respond } = (await server.ssrLoadModule(
        '/src/entry-server.tsx',
      )) as typeof import('./src/entry-server.tsx')
      return respond(request, (file) => server.transformIndexHtml(request.url, readFileSync(file, 'utf8')))
    })
    // After the middleware of Vite, which answers for source files and the public folder.
    return () => {
      server.middlewares.use(async (request, response, next) => {
        try {
          await answer(request, response)
        } catch (error) {
          next(error)
        }
      })
    }
  },
  hotUpdate({ modules, server }) {
    // Components exist only on the server, where Vite has no page to reload by itself.
    if (this.environment.name === 'ssr' && modules.length) server.environments.client.hot.send({ type: 'full-reload' })
  },
}

export default defineConfig(({ command }) => ({
  appType: 'custom',
  plugins: [tailwindcss(), pages],
  environments: {
    client: {
      // Public values that the Studio needs in the browser.
      define: {
        'process.env.SANITY_PROJECT_ID': JSON.stringify(projectId),
        'process.env.SANITY_DATASET': JSON.stringify(dataset),
      },
      build: {
        outDir: 'dist/client',
        // The Studio needs a project: `npm run setup`.
        rolldownOptions: { input: ['index.html', ...(projectId ? ['studio.html'] : [])] },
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
