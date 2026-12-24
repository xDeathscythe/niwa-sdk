# Niwa SDK

Add a sales assistant, a product catalog, checkout and booking to a website. The widget runs on your site. Your products, orders and settings live in your Niwa workspace at [hub.niwachat.com](https://hub.niwachat.com/sdk).

```sh
npm install niwa-ai
node node_modules/niwa-ai/cli.js --store STORE_ID --base https://hub.niwachat.com --app auto
```

The command shows the change it would make. Add `--write` to apply it, `--check` to verify it and `--remove --write` to undo it. It supports Next.js, Vite, TanStack Start, SvelteKit, Create React App and plain HTML. Your public store ID is in the workspace under **Install & billing**.

Always run the command by its path inside `node_modules`. A bare `npx niwa` can download a different package that is not ours.

For a site without a build step, put one script before `</body>`:

```html
<script defer src="https://hub.niwachat.com/embed.js" data-store="STORE_ID"></script>
```

- [Start a new website](docs/site-kit.md)
- [Package reference](sdk/README.md)
- [Installation guide](docs/installation.md)
- [Instructions for coding agents](sdk/AGENTS.md)
- [Next.js and Vite examples](sdk/examples/README.md)

## Coding agent plugins

Claude Code:

```sh
claude plugin marketplace add xDeathscythe/niwa-sdk
claude plugin install niwa-setup@niwa
```

Cursor reads the same plugin from `plugins/niwa-setup`. The Framer and Webflow plugin sources are in `plugins/builders`.

## Support

Write to us through [niwachat.com/contact](https://niwachat.com/contact/). Please report a security problem there too, and leave customer data and keys out of the message. See [LICENSE.md](LICENSE.md) for the terms of use.
