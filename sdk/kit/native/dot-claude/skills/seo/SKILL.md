---
name: seo
description: Titles, descriptions, sharing images, hreflang, structured data, sitemap, robots and the feed. Use when search results or link previews need work.
---

# Search and sharing

`{{seo}}` makes everything from the page and the site document. The template of the page head only prints it.

- Title: the search title, or the page title with the name of the business.
- Description: the search description, then the excerpt, then the site description.
- Image: the page, then the article cover, then the site. Cropped to 1200 by 630 around the hotspot.
- Structured data: Organization, WebSite, WebPage, BreadcrumbList, BlogPosting and FAQPage. It repeats what the page shows. Never add ratings, prices or claims that are not visible.
- `/sitemap.xml` lists every page with its languages. "Hide from search engines" takes a page out.
- `/robots.txt` blocks everything on previews and while `SITE_PASSWORD` is set.

New structured data belongs in the same file. It goes into the page through the function that keeps content from closing the script.

Check a change with `curl -s http://localhost:3000/about | grep -o '<title>.*</title>'` and with the Rich Results Test of Google after the deploy. Set `SITE_URL` on the host, or every address in these files is wrong.
