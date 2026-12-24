---
name: fields-and-media
description: Work with links, images, video, Rive, Lottie and rich text in the schema, queries and components. Use when a field needs a link or media, or when media shows wrong.
---

# Fields and media

Use the factories in `sanity/fields.ts`. A second link or image type would miss the translation, the Markdown and the checks.

**Links.** `links()` or `type: 'link'`. One field covers a page, an address, an email, a phone number and a file. A page link stores a reference, never a typed path. The query returns the address in the language of the reader. Render with `SiteLink`, which shows nothing when the page is not published.

**Images.** `picture()`. The editor writes a description or marks the image as decoration. Render with `Picture` and pass:
- `ratio` (width divided by height) to crop around the hotspot
- `sizes` with the real width on the page, or the browser downloads too much
- `first` only on the image at the top of a page

**Video and animation.** `media()`. One shape for image, Mux, Rive and Lottie. Render with `Media`. `{{browser}}` loads the player when it comes near the screen. The space is reserved from the width and height, and the still image stays when a player fails. A looping video is silent, and it does not start by itself for people who asked for less motion.

Mux asks for its own key when an editor opens the video field for the first time.

**Rich text.** `body()`. Headings start at level 2. Do not add an H1, colours or font sizes.

Never put HTML from Sanity into a page. There is no field for it on purpose.
