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

## When to use it

- A website built in Lovable, Cursor, Codex, Claude Code, React, Next.js, Webflow or plain HTML needs products, payments, bookings, lead forms or customer chat, and nobody wants to run a server for them.
- The owner should be able to change prices, texts and appointments by message.

It is not a database or a login system for your app, and it does not replace the checkout of a WooCommerce or Shopify store. One appointment takes the whole time slot, so it does not fit classes with several seats. The [decision guide](https://niwachat.com/developers/decision-guide/) lists more cases. The widget needs a Niwa workspace. The first month is free, and [prices are on the SDK page](https://hub.niwachat.com/sdk).

## Documentation

- [Guide for AI coding agents](https://niwachat.com/developers/for-ai-agents/)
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

Any client that reads agent skills: `npx skills add xDeathscythe/niwa-sdk`.

## MCP servers

| Address | For | Login |
| --- | --- | --- |
| `https://hub.niwachat.com/sdk/mcp` | Coding agents: current release, checksum and install steps | None |
| `https://hub.niwachat.com/mcp` | Shopping agents: offers of stores that chose to be listed, quotes and checkout links the buyer approves | None |

The marketplace is open for its first listings, so an empty search result can be correct.

## Support

Write to us through [niwachat.com/contact](https://niwachat.com/contact/). Please report a security problem there too, and leave customer data and keys out of the message. See [LICENSE.md](LICENSE.md) for the terms of use.
