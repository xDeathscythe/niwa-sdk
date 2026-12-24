## Nuxt

- Every page is `src/pages/[...path].vue`. Content does not get page files. The Vue code is in `src`, the server code in `src/server`.
- `src/server/middleware/site.ts` runs before each request: password, language, Markdown and the function that reads the page. A page gets its content from `event.context.view()`, which is `src/server/view.ts`. Do not import `src/server/load.ts` in a Vue file: Vue and the server are two bundles, and the webhook clears only the cache of the server.
- `features.noScripts` is `all`, so no visitor downloads Vue. `@click`, `ref`, `onMounted` and `useFetch` in the browser do nothing here, and links open without a router. Browser code is a program in `src/client`: add its name to `browser.config.ts` and to `src/client/address.ts`, and put `program('name')` into `script` of `useHead`.
- `browser.config.ts` builds only these programs. The configuration of the site is in `nuxt.config.ts`.
- Functions of Nuxt are there without an import. Components are not: import them, with the ending `.vue`. In `src/server` import the helpers from `nuxt/server`.
- Pages are made on each request from content that `src/server/load.ts` keeps. Do not add `prerender`, `swr` or `isr` rules: preview, the password and the webhook would not reach the page.
- Settings are read from `process.env`, not from `runtimeConfig`.
- The MCP server `nuxt` has the documentation. Look there before you use an API from memory.
