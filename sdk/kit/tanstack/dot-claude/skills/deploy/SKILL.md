---
name: deploy
description: Put the site on Vercel or a server, with a staging copy. Use for the first deploy, environment variables, passwords and problems that appear only online.
---

# Deploy

1. `npm run check && npm run build`
2. Set the variables of `.env` on the host. `SITE_URL` is the public address with https. `SANITY_PROJECT_ID` and `SANITY_DATASET` must also be set during the build, because the Studio needs them.
3. Deploy.
4. `npm run setup -- --site https://www.example.com` allows the address in Sanity and adds the webhook. It changes an existing one instead of adding a second.
5. Publish a small change in the Studio and reload the live page. It must show at once.

**A server.** `npm run build`, then `npm start` with `PORT` and `HOST`. It needs the folder `.output` and, until a Sanity project is connected, `sanity/seed` and `public/seed`. Run one process: the cache is in its memory. The log says "Runtime Cache unavailable", which is correct outside Vercel. HTTPS comes from the proxy in front. It has to pass on `Host` and `X-Forwarded-For`: the contact form compares the first and counts messages by the second.

**Vercel.** Import the repository. Nitro, which makes the build, recognises Vercel. Content is kept in its Runtime Cache, which the webhook clears. Turn on Web Analytics in the project if the owner wants numbers: it counts without cookies. Test the languages, a `.md` address and a publish before you move a domain.

**Staging.** Give the copy its own dataset (`SANITY_DATASET=staging`) and `SITE_PASSWORD=client:some-long-password`. The password covers every page and every file made from content. Pictures and scripts in the public folder stay readable. Search engines are told to stay away.

**Another CDN in front** must not keep HTML. The webhook cannot clear it.

Ask the owner before you deploy to production, change DNS or buy anything.
