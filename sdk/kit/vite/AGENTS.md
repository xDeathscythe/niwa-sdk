## React with Vite

- `src/entry-server.tsx` answers every request, during development and on the server. Pages come from its `page` function. Content does not get routes of its own.
- `src/server/before.ts` runs first: password, language, Markdown and addresses with a slash at the end.
- React makes HTML on the server and is not sent to the browser. The components have no state, so starting React there would send the page a second time and change nothing. `useState`, `useEffect` and `onClick` do nothing. Browser code goes into `src/client/elements.ts`.
- `index.html` is the frame of every page and `studio.html` the one of the Studio. `src/head.tsx` prints titles and tags for search engines. The server fills in `<html lang="en">`, `<!--head-->` and `<!--body-->`, so keep these three as they are.
- `vite.config.ts` runs the site during development, `src/server.ts` starts the built one. A setting for one does not change the other.
- The build puts the project ID and dataset of `.env` into the Studio. All other settings are read when the server starts.
- The cache is in the memory of one process (`src/server/load.ts`). Do not start several.
- Documentation: https://vite.dev/llms.txt. Look there before you use an API from memory.
