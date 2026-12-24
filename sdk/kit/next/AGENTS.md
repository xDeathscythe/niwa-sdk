## Next.js

- Every page is `src/app/(site)/[lang]/[[...path]]/page.tsx`. Content does not get route files.
- `src/proxy.ts` adds the language to the address inside the server. Visitors never see `/en`.
- Pages are made in the build and kept until the webhook clears them. Do not read `headers()`, `cookies()` or `searchParams` in a page or layout: it would make every visit slow.
- React Compiler is on. Do not add `useMemo` or `useCallback` for speed.
- The documentation of the installed version is in `node_modules/next/dist/docs`. Read it before you use an API from memory.
- The MCP server `next-devtools` reads errors and routes of the running site.
