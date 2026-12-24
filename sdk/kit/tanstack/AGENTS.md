## TanStack Start

- Every page is `src/routes/$.tsx`. Content does not get route files. The other files in `src/routes` are single addresses such as `robots.txt` and the API.
- `src/start.ts` runs before each route: password, language, Markdown and preview. Its rules are in `src/server/before.ts`.
- Pages are finished HTML and React does not start in the browser. `useState`, `useEffect`, `onClick`, `<Link>` and client navigation do nothing. Do not add `<Scripts />` of TanStack or `hydrateRoot`: the components read settings of the server, and every page would carry its content twice. Browser code goes into `src/client/elements.ts`, and what it needs from the server gets a file in `src/routes/api`. `createServerFn` does not work without the React of the browser.
- `src/client.ts` loads that browser code, `src/server.tsx` makes the HTML. Links are ordinary links, and CSS makes the transition between pages.
- Nobody edits `src/routeTree.gen.ts` by hand. `npm run dev`, `npm run build` and `npm run types` write it from the names of the route files. Commit it. `tsr.config.json` keeps the three results the same.
- Settings are read from `process.env`. `vite.config.ts` loads `.env`. The build puts the project ID and dataset into the Studio.
- Documentation: https://tanstack.com/llms.txt. Look there before you use an API from memory. This is not Next.js: there is no `"use client"` and no `"use server"`.
