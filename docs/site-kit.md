# Site kit: start a new website

`niwa create` writes a complete website with its content in [Sanity](https://www.sanity.io) and Niwa already in place. Use the [installer](installation.md) for a site that exists.

## Start

You need Node.js 24.12 or newer. Get the package in a helper folder, check it and create the site beside it. The start page of the SDK shows the check with the digest of the current release.

```sh
mkdir niwa-kit && cd niwa-kit
# download and verify the archive as shown on the SDK page, then:
node node_modules/niwa-ai/cli.js create ../my-site --framework next --store STORE_ID
cd ../my-site
npm install
npm run dev
```

The site opens on http://localhost:3000 with an example business in English and Italian. No account is needed for that. `npm run setup` connects a Sanity project: it signs you in, makes the project and its keys, allows the addresses, adds the webhook, imports the examples and writes `.env`. The helper folder can go.

`--store` is optional. It turns on the chat and the section with live offers.

## Platforms

| `--framework` | Pages are written in | You also need | Runs on |
| --- | --- | --- | --- |
| `next` | React, App Router | | Vercel, Cloudflare Workers, a server |
| `astro` | Astro and React | | Vercel, a server |
| `react-router` | React | | Vercel, a server |
| `tanstack` | React, TanStack Start | | Vercel, a server |
| `vite` | React with Vite | | a server, a container |
| `node` | React on a Hono server | | a server, a container |
| `sveltekit` | Svelte | | Vercel, a server |
| `nuxt` | Vue | Node.js 24.15 | Vercel, a server |
| `rust` | Axum with MiniJinja templates | Rust | a server, a container |
| `go` | the standard library of Go | Go 1.27 | a server, a container |
| `python` | FastAPI with Jinja templates | uv, Python 3.14 | a server, a container |
| `laravel` | Laravel with Blade templates | PHP 8.3 with `intl`, Composer | a server with PHP-FPM |

Node.js is needed on your computer for every platform: the Studio and the scripts use it. On your own server run one process, because it keeps the content in its memory. On Vercel the content is in a shared cache, and `laravel` shares it between its PHP processes through files. The deploy guide in each project has the details.

Every platform has the same content model, addresses, Markdown, sitemap and structured data. One test compares all of them with the same reference.

## What is inside

| Part | What it does |
| --- | --- |
| Page builder | 14 sections with rules an editor cannot break. Images, Mux video, Rive and Lottie in one field, and one field for every kind of link |
| Studio | A folder for each language, documents that exist once are locked, preview with click to edit |
| Fetch layer | One cache. A signed webhook clears it on publish, so a change shows at once |
| Search | Titles, descriptions, sharing images around the hotspot, hreflang, sitemap, robots, feed and structured data |
| Languages | The default language has no prefix. A new language stays hidden until its pages are ready |
| Translation with AI | One document or the whole site. Links, images and numbers come from the source, and text that a person edited is left alone |
| Redirects | Managed in the Studio, with checks for loops and existing pages |
| Contact form | Works without JavaScript. Messages go to Sanity and to email |
| For AI agents | Every page as Markdown, and `/llms.txt` |
| For coding agents | `AGENTS.md`, 16 skills, MCP servers, and `agent-browser` with a script that audits a page at two widths |
| Scripts | Setup, backup, copy between datasets, add or remove a language, remove a feature |

## Who owns the website

You do. You may change, publish and sell it, also without Niwa. Only the kit itself may not be resold. The [license](../sdk/LICENSE.md) has the exact words.

## Limits

- The kit needs a Sanity account for real content. The AI translation uses the AI credits of that account.
- The preview, the webhook and the form are tested against a stand-in for the Sanity API. Try each once on your own project before launch.
- The password for a staging copy covers pages and files made from content. Pictures in the public folder stay readable.
- Texts, pictures and the privacy page are examples. Replace them.

## For maintainers

[PLATFORMS.md](../sdk/test/kit/PLATFORMS.md) describes the layers and how to add a platform. After a change run `node client/cli.js create LAB --framework NAME`, `npm install` in it and `node client/test/kit/live.mjs LAB`.
