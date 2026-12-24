# Website

Laravel, Sanity, Blade views and Tailwind. Made with `niwa create`.

```sh
npm install      # also runs composer install and makes the APP_KEY in .env
npm run dev      # http://localhost:3000 with example content, no account needed
npm run setup    # connects your Sanity project and writes .env
```

You need Node 24.12 or newer, PHP 8.3 or newer with the extensions intl, curl and mbstring, and [Composer](https://getcomposer.org). Node runs the Studio and the tools, and PHP answers the visitors.

The Studio is at http://localhost:3000/studio after the setup.

| To do | Command |
| --- | --- |
| Check everything | `npm run check` |
| Remove what you do not need | `npm run trim` |
| Add a language | `npm run language -- add fr` |
| Back up the content | `npm run content -- backup` |

`npm start` shows the built site on your computer. It answers one request at a time. A server uses PHP-FPM, as the deploy guide explains.

[AGENTS.md](AGENTS.md) explains how the project is built. The guides for single tasks are in `.claude/skills`.

The example business, its texts and its pictures are there to be replaced. The Mux player, Rive and Lottie packages are only downloaded by a page that uses them.
