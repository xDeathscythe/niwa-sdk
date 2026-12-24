---
name: forms
description: The contact form and new forms: fields, spam checks, delivery and messages. Use when a form changes, messages do not arrive, or spam gets through.
---

# Forms

`{{form}}` is the form, `{{contact}}` receives it. It works without JavaScript.

**Delivery.** A message is saved in Sanity (`SANITY_WRITE_TOKEN`) and sent by email (`RESEND_API_KEY`, `CONTACT_FROM`, `CONTACT_TO`). One of the two is enough. With neither, a live site tells the visitor that the message was not sent. Keep it that way: a lost message must not look sent.

**Spam.** The server checks the origin, a hidden field, the time since the page opened, the number of messages per address and, with keys, Cloudflare Turnstile. All PHP processes share the counter, and it uses the address of the visitor as PHP sees it. Behind a proxy or a CDN that is the address of the proxy, and all visitors share one counter. Write the addresses of the proxy into `TRUSTED_PROXIES`. For a site under attack add a rule in the firewall of the host.

**A new field**
1. Add it to the form with a label from `src/i18n`.
2. Read it in `{{contact}}` where the message is read, with a length limit.
3. Add it to `sanity/submission.ts` and to the text of the email.
4. Extend the tests of `{{contact}}`.

**A second form** gets its own component and its own route. Share the count of messages per address and the check for programs.

Messages are personal data. They have an ID that starts with `submission.`, which keeps them private in a public dataset. Never save them under an ID without a dot, never log their text, and mention them in the privacy page. `npm run content -- backup` contains them too.
