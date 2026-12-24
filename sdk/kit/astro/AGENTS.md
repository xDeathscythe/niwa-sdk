## Astro

- Every page is `src/pages/[...path].astro`. Content does not get route files.
- `src/middleware.ts` runs before each page: password, language, Markdown and preview.
- Pages are made on each request from content that `src/server/load.ts` keeps. Do not use the route cache of Astro: it answers before the middleware, so preview and password would not work.
- Components are React and render to plain HTML. Do not add a `client:` directive. Browser code goes into `src/client/elements.ts`.
- Settings are read from `process.env`. `astro.config.ts` loads `.env`.
- The MCP server `astro-docs` has the documentation. Look there before you use an API from memory.
