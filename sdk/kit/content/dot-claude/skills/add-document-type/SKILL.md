---
name: add-document-type
description: Add a document type to the Studio, such as events, jobs, products or team members. Use when content needs its own list or its own address.
---

# Add a document type

First choose its kind in `sanity/roles.ts`:

| Kind | Use it for | Example |
| --- | --- | --- |
| `page` with `routable` | many documents, each with an address, one per language | article |
| `one` | exists once per language | homepage, site |
| `shared` | one document for all languages | author |
| `settings` | not content of a page | redirect |

The Studio menu, sitemap, hreflang, llms.txt, cache webhook and translation follow from that entry.

1. Add the role.
2. Add the schema to `documents` in `sanity/documents.ts`. With an address use `page(name, fields)`: it adds title, address, language, search settings and the Markdown switch. A shared type writes its text with `perLanguage`.
3. For a type with an address, add its fields to `pageQuery` in `sanity/queries.ts` and to `Page` in `sanity/types.ts`, then a case in `{{page}}`.
4. A shared type is read through a reference. Use `localized('field')` in the query.
5. Add an example to the seed and run `npm test`.

With a connected project run `npm run setup` again afterwards. It updates the filter of the webhook, so a publish of the new type reaches the site.

Do not store what can be counted or looked up. A "number of articles" field is wrong the next day.
