---
name: agent-readable-pages
description: Markdown versions of pages and /llms.txt for AI agents. Use when an assistant cannot read the site well, or when a section is missing in Markdown.
---

# Pages for AI agents

- `/about.md` is the page `/about` as Markdown. A request for `/about` with `Accept: text/markdown` gets the same answer. Browsers always get HTML.
- `/llms.txt` lists the pages with their descriptions. `/it/llms.txt` does the same for Italian.

Markdown is made from the content on request, so it is never older than the page. An editor can turn it off for one page under **Search and sharing**.

`{{markdown}}` reads field names. When a new section is missing, its field has an unusual name: use the usual one, or add a line to `fields`.

The site lists every page in llms.txt by itself. **Draft llms.txt** in the publish menu of the site document writes a text that people can edit. From then on the text is served as it is, and `{origin}` becomes the address of the site. The AI writes only the descriptions. Titles and addresses come from the content.

```sh
curl -s http://localhost:3000/about.md
curl -s -H 'Accept: text/markdown' http://localhost:3000/about
```
