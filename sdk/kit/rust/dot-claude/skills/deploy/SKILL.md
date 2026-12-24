---
name: deploy
description: Put the site on a server, with a staging copy. Use for the first deploy, environment variables, passwords and problems that appear only online.
---

# Deploy

1. `npm run check && npm run build`
2. Set the variables of `.env` on the host. `SITE_URL` is the public address with https.
3. Deploy.
4. `npm run setup -- --site https://www.example.com` allows the address in Sanity and adds the webhook. It changes an existing one instead of adding a second.
5. Publish a small change in the Studio and reload the live page. It must show at once.

**What the server needs.** One folder with:

```
target/release/site    (site.exe on Windows)
templates/
sanity/export.json
src/i18n/
public/                with assets/ and studio/ from the build
```

Nothing is inside the program itself. Start it in this folder, because it reads the rest from there: `./target/release/site`. Node and Rust are not needed on the server. Build on the same system as the server: a program made on Windows does not run on Linux.

The program reads `.env` in the folder, and variables of the host win. Write a value with a `$` in single quotes there. It listens on `127.0.0.1:3000`, for a proxy such as Caddy or nginx on the same machine. In a container or on a platform that sends traffic from outside, set `HOST=0.0.0.0` and `PORT`. The proxy has to pass `Host` on, or the contact form refuses messages, and has to set `X-Forwarded-For` itself.

**One process.** The cache and the limit of the contact form are in its memory. The webhook reaches one process, so a second one would show old pages for up to an hour. Restart it after a deploy.

**A platform that builds from the repository** needs Rust and Node 24.12 for `npm ci && npm run build`, and starts `npm start`. Give the build `SANITY_PROJECT_ID` and `SANITY_DATASET`, or it makes no Studio.

**Staging.** Give the copy its own dataset (`SANITY_DATASET=staging`) and `SITE_PASSWORD=client:some-long-password`. The password covers every address, also pictures and the Studio. Search engines are told to stay away.

**A CDN in front** must not keep HTML. The webhook cannot clear it.

Ask the owner before you deploy to production, change DNS or buy anything.
