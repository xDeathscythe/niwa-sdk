---
name: browser-testing
description: Look at pages in a real browser and decide whether a change passes. Use after every visible change, before you say that it is done.
---

# Browser testing

`agent-browser` is a dependency of the project and drives an installed Chrome. If it finds none, run `npx agent-browser install` once.

**When.** Always for components, styles, sections and routes. Not for changes of text files, tests or scripts.

**How.** Keep the scope on the pages that the change touches.

```sh
npm run dev
npm run browser -- before about journal     # before the change
npm run browser -- check about journal      # after it
npm run browser -- record journal journal/small-pond
```

Write addresses without the first slash, and a dot for the homepage.

`check` opens each page at 390 and 1440 pixels. It fails on accessibility violations (WCAG 2.2 AA), errors in the console, a page wider than the screen, images that do not load and a wrong number of main headings. With pictures from `before` it also marks what changed.

**What counts as a pass**
1. `check` ends without problems.
2. You opened the pictures in `.browser/after` and the change looks as intended at both widths.
3. The marked differences are only where you expected them.
4. For a form, menu or link: you used it once. `npx agent-browser skills get core` explains the commands.

A green check alone is not a pass. It cannot see an ugly page. Say which pages and widths you looked at, and say so when you could not look.

Close your own sessions with `npx agent-browser --session NAME close`.
