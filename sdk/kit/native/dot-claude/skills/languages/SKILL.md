---
name: languages
description: Add, remove or fix a language of the site. Use for new locales, missing translations of the interface, hreflang and language redirects.
---

# Languages

The list is in `sanity/languages.ts`. The first language has no prefix. With one language, prefixes, hreflang and the switcher are gone.

```sh
npm run language -- add fr
npm run language -- remove it
```

`add` checks that no page uses `/fr`, makes `src/i18n/fr.json` and marks the language as `draft`. Editors can work on it, and nothing on the site leads to it. Translate the file, translate and publish the pages, then remove `draft: true`.

`remove` keeps the documents and prints the addresses that need redirects. Run `npm run content -- backup` first.

**How it fits together**
- Pages, articles and the site document exist once per language. The ID of a translation is the ID of the source with the language: `about` and `about__it`. That is what connects them. Do not rename IDs.
- Categories and authors are one document with a value per language.
- Text of buttons, forms and errors is in `src/i18n`. Every language has the same keys, and `npm test` checks it.
- Dates, prices and country names come from Unicode language data, with the language of the page.
- The server reads the list from `sanity/export.json`. `npm run dev`, `build` and `check` write that file.
- Only the homepage follows the browser language, and only for a visitor who comes from outside.

Never compare words of a language in code. Use a field, a key or a type.
