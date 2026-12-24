# Adding a platform to the site kit

`niwa create FOLDER --framework NAME` joins layers from `client/kit/`. The platform folder comes last, so its files replace files with the same path. Files that start with a dot are stored as `dot-NAME`, because npm and git leave some of them out.

| Layer | Holds | Used by |
| --- | --- | --- |
| `content` | `sanity/` (schema, queries, Studio, seed), `scripts/`, `src/i18n/*.json`, `public/`, agent skills, tests of these | every platform |
| `browser` | `src/client/elements.ts`, `src/styles.css` | every platform |
| `site` | `src/server/` (route rules, SEO, Markdown, files, forms, gate, webhook, a `load.ts` with a cache in memory or on Vercel), their tests | JavaScript platforms |
| `fetch` | password, preview and Studio start for servers that work with `Request` and `Response` | Node.js, Vite, React Router, TanStack Start |
| `react` | `src/components/` | platforms that render React |
| `native` | browser files, Studio as separate files, example content as a small server, `sanity/export.json` | platforms without JavaScript on the server |
| `jinja` | HTML templates in Jinja syntax | Rust, Python |

Read `kit/next` and `kit/astro` first. They show what is left for a platform: connect the request to `route()`, render `PageView` inside `Shell`, print `pageSeo` and `structuredData`, implement `load`, and pass the API routes on.

## What every platform has

1. `kit.json`: `platform`, `title`, `layers`, `paths` (every key of `kit/next/kit.json`, because the agent skills name files through it), `trim.blog` (files that go with the blog), `dev` (programs that `scripts/dev.mjs` starts) and, only when it cannot be avoided, `exceptions` with the reason.
2. `package.json` with `dev` (port 3000), `build`, `start` (obeys `PORT` and `HOST`) and `types` (every static check the platform has). These four work with npm on every platform, whatever the language. Versions are exact.
3. `AGENTS.md` (a `## Title` section of 4 to 8 facts an agent gets wrong otherwise), `README.md`, `dot-mcp.json`, and `dot-claude/skills/deploy/SKILL.md`. A skill of the content layer that is wrong for the platform gets a replacement under the same path. The names of files in skills are `{{key}}` from `paths`.
4. The Studio at `/studio`. JavaScript platforms can embed it. Others build it with `sanity build` into a folder that the server serves. Without a project the address explains `npm run setup`.
5. Native components with the same names (`Picture`, `Media`, `SiteLink`, `Buttons`, `RichText`, `Shell`, one per section) and the same class names, so `styles.css` is shared.

## Behaviour

The code in `kit/site/src/server` is the specification. A platform in another language ports it, function by function, under the same names. The points that ports get wrong:

- **Queries** come from `sanity/export.json` (`npm run export`), never copied by hand. Send `POST {host}/v{apiVersion}/data/query/{dataset}?perspective=published` with `{query, params}`. The host is `https://{project}.api.sanity.io`, or `SANITY_API_HOST` when it is set. Drafts use `perspective=drafts` and the read token.
- **Cache**: answers stay until the webhook clears them, one hour at most. A page that does not exist is not kept, or any visitor could fill the memory. Preview never reads or writes the cache.
- **Preview**: `/api/draft/enable` checks the secret in Sanity the way `@sanity/preview-url-secret` does. The cookie value is an HMAC that nobody can make without the read token.
- **Webhook**: the signature of `sanity-webhook-signature` (`t=…,v1=…`) is HMAC SHA-256 over `t.body` in base64url. Compare in constant time.
- **Password**: checked before everything except `/api/revalidate`.
- **Form**: origin against host, size limit, hidden field, time, five messages in ten minutes per address, optional Turnstile, private ID `submission.UUID`. With nothing configured a live site answers that the message was not sent.
- **Images**: the parameters of `@sanity/image-url` for crop and hotspot. The reference has the exact numbers.
- **Prices**: the number of decimals from the list in `niwa.ts`, never from the language library.
- **Escaping**: everything from Sanity is text. JSON-LD escapes `<`.
- **Errors**: a broken connection to Sanity is a 500 or 503 with a plain page, never a cached empty page and never a stack trace.

No detection by words of a language anywhere. Everything works in every script.

## Done means

```sh
node client/cli.js create ../lab --framework NAME
cd ../lab && npm install && npm run check && cd -
node client/test/kit/live.mjs ../lab
```

- `live.mjs` ends with "All checks passed". It compares every page and file with `reference.json`. Never record the reference from a new platform and never loosen the comparison. If the reference itself looks wrong, say so.
- `npm run check` passes: format, lint, types and tests, with the tools of the language for its own files.
- `npm run dev` shows the example content without an account, and a change of a template shows without a restart by hand.
- `npm run trim -- blog mux rive lottie translate niwa` on a copy, then `npm run check` and a build. Code of a feature stands between `kit:NAME` and `/kit:NAME` comments.
- `npm run language -- add fr` and `-- remove it` on copies, then `npm run check`.
- The homepage, an article and the contact page look like the Next.js edition at 390 and 1440 pixels, and the form answers in the page.
