## SvelteKit

- Every page is `src/routes/(site)/[...path]`. Content does not get route folders. The header, the footer and the site document come from the layout above it.
- `src/hooks.server.ts` runs before each page: password, language, Markdown and preview.
- `csr` is off for every page, so no visitor downloads Svelte. `onclick`, `$state` and `$effect` do nothing here, and the browser follows links without a router. Browser code is a program in `src/client`: add its name to `vite.config.ts` and to `src/client/address.ts`, and print a script with `program('name')`.
- Components may import from `src/server`. That works only because `csr` is off.
- Pages are made on each request from content that `src/server/load.ts` keeps. Do not use `prerender`: preview, the password and the webhook would not reach the page.
- Settings are read from `process.env`, not from `$app/env`. `vite.config.ts` and `npm start` load `.env`.
- This is SvelteKit 3. The configuration is in `vite.config.ts`, there is no `svelte.config.js`, and `$app/stores` and `$lib` are gone. The MCP server `svelte` has the documentation. Look there before you use an API from memory.
