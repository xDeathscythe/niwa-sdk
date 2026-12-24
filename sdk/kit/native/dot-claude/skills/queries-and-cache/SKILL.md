---
name: queries-and-cache
description: Read content from Sanity, and understand when a page updates. Use for new GROQ queries, stale content, revalidation, the webhook and draft preview.
---

# Queries and cache

`{{load}}` is the only place that reads content. Queries are in `sanity/queries.ts`, shared pieces in `sanity/fragments.ts`. `npm run export` writes them to `sanity/export.json` for the server, and `npm run dev`, `build` and `check` do it by themselves. Do not edit that file. A new query also gets a line in `scripts/export.mjs`.

- Every query of a page gets `$language`.
- Name the fields. Do not return `...` or whole documents.
- Filter by `_type` first.
- Keep the condition for future dates (`released`) wherever articles are listed.

**One cache.** Answers are kept until the next publish, one hour at most. Sanity calls `/api/revalidate` after each publish, and that clears them. The address stays `api.sanity.io`: the Sanity CDN would be a second cache that the webhook cannot clear.

**A page shows old content.** Check in this order:
1. Is the document published, or only a draft?
2. Did the webhook arrive? `npx sanity hooks logs` lists the attempts. 401 means that `SANITY_WEBHOOK_SECRET` differs between Sanity and the host. 503 means that the host does not have it.
3. Is the type in the filter of the webhook? Run `npm run setup` again after adding a type.
4. Is another cache in front of the site? It must not keep HTML.

Never "fix" stale content with a short time limit. It hides a broken webhook.

**Preview.** The Studio opens `/api/draft/enable` with a secret for one editor. After that the server reads drafts and keeps nothing. `src/client/preview.ts` connects the page with the Studio. An element with `data-sanity` opens its field after a click.

**Without a project** the same queries run on `sanity/seed/content.ndjson`, also in the tests.
