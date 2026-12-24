---
name: add-section
description: Add or change a section of the page builder. Use when a page needs a new kind of block, or an existing block needs another field.
---

# Add a section

A section lives in three places under one name. `npm test` fails when one is missing.

1. `sanity/sections.ts`: add an entry to `definitions` with `title`, `fields` and `query`. Take the fields from `sanity/fields.ts` (`heading`, `text`, `body`, `links`, `media`, `picture`, `choice`, `line`). The query names each field and uses `linkQuery`, `mediaQuery`, `pictureQuery` or `richTextQuery` for the nested ones.
2. `sanity/types.ts`: add `Base<'name', {…}>` to `Section`.
3. `{{components}}/sections`: add a component with `defineProps<{ section: SectionOf<'name'> } & Context>()` from `props.ts`. The fields are in `section`. Then name the component in `{{sections}}`.

Then:

- Repeated items go into `items`. Give a new item its own object in `sanity/objects.ts`.
- Keep the field names. `{{markdown}}` reads `heading`, `text`, `body`, `links`, `media`, `image`, `items` and `quote`, so a section made of them appears in Markdown without more work.
- A text field with a new name goes into `copyFields` (people read it) or `fixedFields` (a setting) in `sanity/copy.ts`.
- A rule that protects the page, such as "only once", goes into `checkSections`.
- The section heading is an `h2`. Only the opening section has the `h1`.
- Add one example to `sanity/seed/content.ndjson` in every language, run `npm test` and look at it with the browser-testing skill.

An editor sees the section after the Studio reloads. No migration is needed for a new section. For a renamed field see the sanity-project skill.
