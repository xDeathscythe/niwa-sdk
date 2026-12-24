---
name: pages-and-redirects
description: Change addresses, routing, redirects and the 404 page. Use when a page moves, an old site is replaced, or an address does not open.
---

# Pages and redirects

Every page stores its full address, for example `/it/informazioni`. Nothing builds an address from a folder name, so do not add route files for content.

`{{route}}` decides about each request: file, Studio, language redirect, Markdown or page. Both the framework file and the tests use it. Change the rule there and add a case to `tests/requests.test.ts`.

**A page moved.** Change its address in the Studio, then add a redirect under **Redirects**. Internal links follow by themselves because they point at the document. A redirect works only when no page has the old address. The Studio refuses anything else, and also a redirect to itself.

**An old site is replaced.** Collect the old addresses from its sitemap and from Search Console. Write them as NDJSON and import them:

```json
{"_id":"redirect-old-about","_type":"redirect","from":"/old-about.html","to":"/about","permanent":true}
```

```sh
npm run content -- backup
npx sanity datasets import redirects.ndjson --dataset production --missing
```

Addresses with a file ending such as `/about.html` work too.

Point each old address at the page with the same content. Many redirects to the homepage are treated as "not found".
