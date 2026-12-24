---
name: deploy
description: Put the site on a server or a container host, with a staging copy. Use for the first deploy, environment variables, passwords and problems that appear only online.
---

# Deploy

The site needs its Node.js server, so a host for static files is not enough. The server is one process and runs on any server or container host with Node 24.12 or newer. It is not made for functions such as Vercel or Cloudflare Workers: the cache lives in the memory of the process.

1. `npm run check && npm run build`
2. Set the variables of `.env` on the host. `SITE_URL` is the public address with https. `SANITY_PROJECT_ID` and `SANITY_DATASET` must also be set during the build, because the Studio needs them.
3. Deploy.
4. `npm run setup -- --site https://www.example.com` allows the address in Sanity and adds the webhook. It changes an existing one instead of adding a second.
5. Publish a small change in the Studio and reload the live page. It must show at once.

**What the server needs.** The folder `dist`. Every package is inside it, so `node_modules` can stay behind. Until a Sanity project is connected it also reads `sanity/seed` and `public/seed`.

**Start.** `npm start` with `PORT` and `HOST`, or `node dist/server/server.js` in the folder that contains `dist`. Let systemd, pm2 or the host start it again after a crash. Run one process.

**HTTPS** comes from the proxy in front, such as Caddy or nginx. It has to pass on `Host` and `X-Forwarded-For`: the contact form compares the first and counts messages by the second.

**Container.**
```dockerfile
FROM node:24-slim
WORKDIR /app
COPY . .
ARG SANITY_PROJECT_ID SANITY_DATASET=production
RUN npm ci && npm run build
ENV HOST=0.0.0.0 PORT=3000
CMD ["node", "dist/server/server.js"]
```
Add a `.dockerignore` with `node_modules`, `dist` and `.env`.

**Staging.** Give the copy its own dataset (`SANITY_DATASET=staging`) and `SITE_PASSWORD=client:some-long-password`. The password covers every page and every file made from content. Pictures and scripts in the public folder stay readable. Search engines are told to stay away.

**Another CDN in front** must not keep HTML. The webhook cannot clear it.

Ask the owner before you deploy to production, change DNS or buy anything.
