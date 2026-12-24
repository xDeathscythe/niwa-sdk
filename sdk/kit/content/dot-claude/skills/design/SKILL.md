---
name: design
description: Change colours, type, spacing and components of the site. Use for a new brand, a new look or a component that does not fit.
---

# Design

The tokens are at the top of `{{styles}}`: `paper`, `ink`, `soft`, `line`, `accent`, two fonts and one radius. Start there. Tailwind makes classes from them (`bg-paper`, `text-soft`, `border-line`).

- Change a token before you change a component.
- Shared styles are `wrap`, `title-1` to `title-3`, `lead`, `button`, `text-link` and `prose`. Everything else is a class in the component.
- Text needs a contrast of 4.5 to 1 on its background, large text and field borders 3 to 1.
- A font file goes into `public/fonts` as WOFF2 with `font-display: swap` and only the weights in use.
- Focus stays visible. Hover is never the only sign.
- Motion is short and stops with `prefers-reduced-motion`. An article cover moves from the list to its page through `view-transition-name`. A name may appear once per page.

The example illustrations and texts belong to the kit. Replace them, and give the site its own idea of a layout instead of new colours on the same one.

After a change run the browser-testing skill on every page that uses the component.
