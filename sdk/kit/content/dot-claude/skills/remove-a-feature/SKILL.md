---
name: remove-a-feature
description: Take a feature out of the project: blog, Mux, Rive, Lottie, AI translation or Niwa. Use when the site will never need it.
---

# Remove a feature

```sh
git status                 # commit first
npm run trim               # the list
npm run trim -- mux lottie
npm install && npm run check
```

The script deletes the files of the feature, its packages, its example content and the code between `kit:name` and `/kit:name`. `git restore .` brings it back.

Documents in Sanity stay. Delete them in the Studio when nobody needs them, and add redirects for their addresses.

When you add code that belongs to one of these features, put it between the same markers. `npm test` checks that every marker is closed.
