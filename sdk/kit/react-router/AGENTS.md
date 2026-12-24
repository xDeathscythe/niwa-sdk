## React Router

- `src/routes.ts` lists every address. Pages come from `src/routes/page.tsx`. Content does not get routes of its own.
- The middleware in `src/root.tsx` runs before each route: password, language, Markdown and preview. Its rules are in `src/server/before.ts`.
- Pages are finished HTML. `<Scripts />` of React Router is left out on purpose, so `useState`, `useEffect`, `onClick`, `useFetcher` and `clientLoader` do nothing. Do not add it: the components read settings of the server, and every page would carry its content twice. Browser code goes into `src/client/elements.ts`.
- `src/entry.client.ts` loads that browser code and `src/entry.server.tsx` puts it into the page. Links are ordinary links, and CSS makes the transition between pages.
- Settings are read from `process.env`. `vite.config.ts` loads `.env`. The build puts the project ID and dataset into the Studio.
- Types of a route come from `./+types/NAME`. `npm run types` makes them.
- The documentation of the installed version is in `node_modules/react-router/docs`. Read it before you use an API from memory.
