# Working on this website

A website with its content in Sanity. Editors change it in the Studio at `/studio`. Read this file first, then the skill for your task. The decisions below are made. Follow them instead of adding a second way.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | The site on http://localhost:3000, with example content until Sanity is connected |
| `npm run check` | Format, lint, types and tests. Run it before you say that you are done |
| `npm run format` | Repairs format and simple lint errors |
| `npm run browser -- check about` | Looks at a page in Chrome at two widths |
| `npm run setup` | Connects a Sanity project. Needs the owner to sign in |
| `npm run content` | Backs up content or copies it between environments |
| `npm run language` | Adds or removes a language |
| `npm run trim` | Removes a feature that the site will not use |

## Where things are

| Place | What is in it |
| --- | --- |
| `sanity/` | Schema, queries and Studio. Imports only its own files and packages, so it can move to another project |
| `sanity/roles.ts` | Every document type and what it is for. Menu, sitemap, cache and translation follow it |
| `sanity/sections.ts` | The page builder: fields and query of each section |
| `{{components}}/` | Components without browser state. They render on the server |
| `{{browser}}` | All code that runs in the browser: the form and the media players |
| `{{server}}/` | Loading, routing, SEO, Markdown, forms. No framework in these files |
| `src/i18n/` | Text of the interface in each language |
| `tests/` | Run without a server and without an account |

<!-- framework -->

## Rules

1. Content comes from Sanity through `load`. No text for visitors in a component: use a field, or `src/i18n` for the interface.
2. New fields come from `sanity/fields.ts`. New document types start in `sanity/roles.ts`.
3. Links to pages are references. Never store or build a path.
4. One cache, cleared by the webhook. No time limits to hide stale content.
5. Browser code only when HTML and CSS cannot do it.
6. Never put HTML from content into a page. Never print or commit a value of `.env`.
7. Imports of TypeScript files name the ending: `./fields.ts`.
8. After a visible change look at the page. The browser-testing skill says what counts as a pass.
9. Do not deploy, delete content or change a live dataset without the owner's yes.

## Skills

They are in `.claude/skills/NAME/SKILL.md`. Claude Code and Cursor load them by themselves. With another agent open the file.

| Skill | For |
| --- | --- |
| `add-document-type` | Add a document type to the Studio, such as events, jobs, products or team members |
| `add-section` | Add or change a section of the page builder |
| `agent-readable-pages` | Markdown versions of pages and /llms.txt for AI agents |
| `ai-translation` | Translate content with AI in the Studio and control what the AI may change |
| `browser-testing` | Look at pages in a real browser and decide whether a change passes |
| `deploy` | Put the site online, with a staging copy |
| `design` | Change colours, type, spacing and components of the site |
| `fields-and-media` | Work with links, images, video, Rive, Lottie and rich text in the schema, queries and components |
| `forms` | The contact form and new forms: fields, spam checks, delivery and messages |
| `languages` | Add, remove or fix a language of the site |
| `niwa` | The Niwa chat, the live catalog and owner tools on this site |
| `pages-and-redirects` | Change addresses, routing, redirects and the 404 page |
| `queries-and-cache` | Read content from Sanity, and understand when a page updates |
| `remove-a-feature` | Take a feature out of the project: blog, Mux, Rive, Lottie, AI translation or Niwa |
| `sanity-project` | Connect Sanity, back up content, copy between environments and change existing documents |
| `seo` | Titles, descriptions, sharing images, hreflang, structured data, sitemap, robots and the feed |
