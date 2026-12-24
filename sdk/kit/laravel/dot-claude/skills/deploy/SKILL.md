---
name: deploy
description: Put the site on a server, with a staging copy. Use for the first deploy, environment variables, passwords and problems that appear only online.
---

# Deploy

1. `npm run check && npm run build`
2. Put the values of `.env` on the server. `SITE_URL` is the public address with https.
3. Copy the site and run the commands below.
4. `npm run setup -- --site https://www.example.com` allows the address in Sanity and adds the webhook. It changes an existing one instead of adding a second.
5. Publish a small change in the Studio and reload the live page. It must show at once.

**What the server needs.** PHP-FPM 8.3 or newer with the extensions intl, curl, mbstring and opcache, nginx, Composer, and one folder with:

```
artisan  composer.json  composer.lock  .env
app/  bootstrap/  config/  resources/  routes/  storage/
sanity/export.json
src/i18n/
public/                with assets/ and studio/ from the build
```

Node is not needed on the server. After each deploy, and after each change of `.env`:

```sh
composer install --no-dev --optimize-autoloader
php artisan optimize          # freezes the settings and compiles the views
php artisan cache:clear       # content that the old version kept
sudo systemctl reload php8.3-fpm
```

Run them as the user of PHP-FPM (`sudo -u www-data …`), because that user has to write to `storage/` and `bootstrap/cache/`. `APP_KEY` belongs to one installation. Make one on the server with `php artisan key:generate --show` and keep it out of git.

**nginx.** PHP answers everything except programs, styles and fonts, so the password of a staging copy covers pages, pictures and the Studio.

```nginx
server {
  server_name www.example.com;
  root /srv/site/public;
  client_max_body_size 64k;
  gzip on;
  gzip_types text/css text/javascript application/javascript application/json application/xml image/svg+xml text/markdown text/plain;

  location ~ \.(js|css|woff2)$ {
    try_files $uri /index.php;
    add_header Cache-Control no-cache;
    add_header X-Content-Type-Options nosniff;
  }
  location / {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root/index.php;
    fastcgi_param SCRIPT_NAME /index.php;
    fastcgi_pass unix:/run/php/php8.3-fpm.sock;
  }
}
```

Add TLS, for example with certbot. The webhook of Sanity needs https. `client_max_body_size` stops a form that is too large while it arrives. On Apache `public/.htaccess` does the same work, with `public/` as the document root.

**The cache** is in `storage/framework/cache`, shared by all PHP processes. Several machines need one shared store, or the webhook clears only one of them: set `CACHE_STORE=redis` with a Redis database of its own, because a publish empties it.

**Behind a proxy or CDN** set `TRUSTED_PROXIES` to its addresses, separated by commas. Without it all visitors share one limit in the contact form. The proxy has to pass `Host` on, or the form refuses messages. It must not keep HTML, because the webhook cannot clear it.

**Errors** are in the log of PHP-FPM or nginx. Visitors see a plain page. `SITE_DEV` shows the source of an error and must never be set on a server.

**A platform that builds from the repository** needs PHP, Composer and Node 24.12 for `npm ci && npm run build`. Give the build `SANITY_PROJECT_ID` and `SANITY_DATASET`, or it makes no Studio. Do not use `npm start` there: it answers one request at a time.

**Staging.** Give the copy its own dataset (`SANITY_DATASET=staging`) and `SITE_PASSWORD=client:some-long-password`. Search engines are told to stay away.

Ask the owner before you deploy to production, change DNS or buy anything.
