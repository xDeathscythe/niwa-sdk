# Website

Rust with Axum, Sanity, Jinja templates and Tailwind. Made with `niwa create`.

```sh
npm install
npm run dev      # http://localhost:3000 with example content, no account needed
npm run setup    # connects your Sanity project and writes .env
```

You need Node 24.12 or newer and Rust 1.89 or newer. Node runs the Studio and the tools, and Rust answers the visitors. The first start compiles for some minutes.

The Studio is at http://localhost:3000/studio after the setup.

| To do | Command |
| --- | --- |
| Check everything | `npm run check` |
| Remove what you do not need | `npm run trim` |
| Add a language | `npm run language -- add fr` |
| Back up the content | `npm run content -- backup` |

[AGENTS.md](AGENTS.md) explains how the project is built. The guides for single tasks are in `.claude/skills`.

The example business, its texts and its pictures are there to be replaced. The Mux player, Rive and Lottie packages are only downloaded by a page that uses them.
