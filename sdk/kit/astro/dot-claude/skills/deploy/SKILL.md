---
name: deploy
description: Put the site on Vercel or a server, with a staging copy. Use for the first deploy, environment variables, passwords and problems that appear only online.
---

# Deploy

1. `npm run check && npm run build`
2. Set the variables of `.env` on the host. `SITE_URL` is the public address with https.
3. Deploy.
4. `npm run setup -- --site https://www.example.com` allows the address in Sanity and adds the webhook. It changes an existing one instead of adding a second.
5. Publish a small change in the Studio and reload the live page. It must show at once.

**Vercel.** Import the repository. Nothing needs a setting. Turn on Web Analytics in the project if the owner wants numbers: it counts without cookies.

**A server.** `npm run build`, then `npm start` with `PORT` and `HOST`. Run one process: the cache is in its memory. The log says "Runtime Cache unavailable", which is correct outside Vercel.

**Staging.** Give the copy its own dataset (`SANITY_DATASET=staging`) and `SITE_PASSWORD=client:some-long-password`. The password covers every page and every file made from content. Pictures and scripts in the public folder stay readable. Search engines are told to stay away.

**Another CDN in front** must not keep HTML. The webhook cannot clear it.

Ask the owner before you deploy to production, change DNS or buy anything.
