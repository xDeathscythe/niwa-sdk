## Node.js with Hono

- `src/app.tsx` has every address. Pages come from its last route. Content does not get routes of its own.
- `src/server/before.ts` runs before each route: password, language, Markdown and addresses with a slash at the end.
- React runs only on the server and makes plain HTML (`renderToString`, no hydration). `useState`, `useEffect` and `onClick` do nothing. Browser code goes into `src/client/elements.ts`.
- `src/document.tsx` prints the head. A new browser file is named there with `asset()` and in the `input` list of `vite.config.ts`.
- `npm run dev` runs `src/app.tsx` inside Vite. `src/server.ts` only starts the built site and serves its files, so a change there shows after `npm run build`.
- The build puts the project ID and dataset of `.env` into the Studio. All other settings are read when the server starts.
- The cache is in the memory of one process (`src/server/load.ts`). Do not start several.
- Documentation: https://hono.dev/llms.txt and https://vite.dev/llms.txt. Look there before you use an API from memory.
