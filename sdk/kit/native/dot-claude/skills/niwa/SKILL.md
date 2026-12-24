---
name: niwa
description: The Niwa chat, the live catalog and owner tools on this site. Use when the chat is missing, offers do not show, or the owner wants booking, checkout or a sales assistant.
---

# Niwa

`NIWA_STORE` in `.env` turns on the chat on every page. The store ID is in **Install & billing** on hub.niwachat.com. It is public. Never put an owner link, a password or a seller token into this project.

- `{{shell}}` prints one script. A page needs exactly one launcher, so do not add a second script or component.
- The section **Products or services from Niwa** shows the public offers. They are kept for five minutes. When Niwa does not answer, the page shows a sentence and stays complete.
- Prices are in the unit that the payment provider charges. The server formats them. Do not format them again: language data gets some currencies wrong.
- Register the domain in the workspace, or the chat refuses it. On localhost use a store of a local Niwa server and set `NIWA_BASE`.
- With `SITE_PASSWORD` set, the Hub cannot open the site for its installation check.

Measurement is off. Set `data-analytics-consent="true"` on the script only when a consent manager says so.

With a content security policy allow `https://hub.niwachat.com` in `script-src`, `connect-src`, `img-src`, `font-src` and `media-src`.

Check: open a page, open the chat, ask about one offer and compare the price with the workspace.
