# Set up a shopping agent

Open **MCP** in the merchant workspace. Share the generated public configuration or coding brief with the appropriate client.

## Test the public connection

Select **Test connection** beside **MCP · Catalog**. The browser checks `/mcp` on the current Hub or local server, then displays the elapsed time and the names of four tools. It checks the server identity, protocol, version and read-only input definitions for `list_merchants`, `search_products`, `get_product` and `list_slots`. It sends no credentials, never follows a redirect and never invokes a tool. The result lasts only for the current page.

A successful check can appear alongside **Discovery off**. Merchant publication, private agent permissions and website installation are separate checks. For an unexpected response, reload the page and retry. If the result persists, check that the proxy accepts JSON POST requests on the Hub's `/mcp` path. An unreachable endpoint or a timeout does not change any access settings.

## Connect a buyer tool

1. Check the store ID and current eligibility count. Enabling discovery alone does not make a listing available. A public offer needs an active store, publication, a current data source and available stock. A service also needs a future opening. Follow **Open catalog** to address visibility. Reload the page after a change.
2. Pick **Cursor**, **Codex**, **Claude** or **JSON**. The Cursor link opens the client’s review prompt. Copy the displayed server entry or select **Download config**. Use the destination shown under the preview. Preserve any other servers and local settings.
3. Start a fresh client session with the project open. The public Streamable HTTP server at `/mcp` serves multiple participating merchants. Select **Merchant profile** to verify the public store ID and origin. Copy the filter in **Search this store** into a `search_products` call. Verify that each returned offer belongs to the intended merchant.

| Selection | Project destination | Format |
| --- | --- | --- |
| Cursor | `.cursor/mcp.json` | JSON with a `mcpServers` entry |
| Codex | `.codex/config.toml` | TOML with a `[mcp_servers.niwa-marketplace]` table |
| Claude or JSON | `.mcp.json` | Explicit HTTP transport and public server URL for Claude Code and compatible clients |

The public configuration contains only the marketplace endpoint. It does not constrain the server to one merchant. Keep the store filter when adding product or delivery criteria. If the live profile is unavailable or mismatched, stop the site-specific lookup. See buyer tools and discovery for comparisons and buyer confirmation.

## Hand a website install to a coding agent

Start with **Auto** under **Coding agent brief** or select an explicit project type. **Next.js** expects one conventional root layout. **TanStack Start** reads the React document in `src/routes/__root.tsx` or `.jsx`. **Vite** and **HTML** use the project’s `index.html`. Select **Read the brief** to inspect the instructions. Copy or download the brief for the coding agent. The selected MCP format controls the `--mcp` flag.

Use the SDK download on the page, or the matching local archive in the server distribution. The brief gives the exact version and install command. Install that archive from the storefront project before running its installer. A local Vite preview for the demo store uses the following command.

```sh
node node_modules/@niwachat/sdk/cli.js --store atelier --base http://127.0.0.1:4317 --app vite --mcp cursor
```

Check the proposed files and verify the registered store. Once the owner approves the changes, append `--write`. If the project already has a custom MCP configuration, preserve it and merge the public entry manually. You can omit `--mcp` for a storefront-only install. To undo generated edits, repeat the original command with `--remove --write`. Inspect the project diff and remove the package only if the site no longer uses it.

Build the storefront and open Niwa. Run the installation check from **Install & billing**. The MCP page reports the latest matching check. This diagnostic concerns the storefront widget. It does not verify a client’s MCP session, third-party distribution or a payment provider.

## Builder and agent shortcuts

Use **Website assistant** to choose a published native service or **Storefront**. If the only published offer is one native appointment service, the page selects it automatically. With several offers, choose the intended service first. This changes the installation materials for the current visit. It leaves the live site, catalog, discovery and calendar untouched.

**Website builders** shows the corresponding footer snippet. On a hosted Hub, **Draft in Lovable** opens an unsent prompt with the public identifiers and script. Check for an existing widget before adding one. For appointments the snippet loads `native-embed.js` with `data-service`, while the coding brief and local MCP launch configuration include `--service ID`. The [installer](installation.md) checks that the service still belongs to this business before applying an edit. Always verify available times on the site before retiring another scheduler.

For a [Lovable export](https://docs.lovable.dev/integrations/github), preview locally on a separate working copy. Publishing or pushing to a connected branch can affect the project. Use **Auto** to distinguish a TanStack Start root from a Vite HTML entry. A [custom MCP server in Lovable chat](https://docs.lovable.dev/integrations/custom-mcp) provides design-time context only. For the public shopping endpoint select **No authentication**. Keep owner and planner credentials out of the prompt.

**Local installation MCP** provides JSON for a project-scoped stdio connection. Verify the Node command and project root before enabling it. The default connector previews installation without changing any files. Installation permissions stay separate from planner, seller and public shopping connections.

## Protect private access

Choose Content agent to share one article or landing-page revision, or to receive new proposals. The private `/content/mcp` connection uses its own short-lived credential. Only the owner can accept the text and confirm publication.

Use **Issue or revoke** for dedicated planner credentials. A planner can see this store’s native inventory and drafts and submit edits. The owner decides in **Review proposals**.

For direct seller access, open **Manage seller access** on the hosted Hub and sign in with the owner's passkey. Check the business and read the complete permission list before granting access. Use a planner when each proposed catalog change needs approval. Keep both credentials out of website code, public configurations and prompts.

## Connect your own coding tool

The owner's private server at `https://hub.niwachat.com/owner/mcp` gives a coding tool the same tools as the owner's chat. Open **MCP** in the workspace, create a token under **Access tokens** and choose what it may do: read the site, change the site, or give Niwa a whole task. It lasts one day, one month or one year and can be revoked at any time.

Claude Code:

```sh
claude mcp add --transport http niwa https://hub.niwachat.com/owner/mcp --header "Authorization: Bearer TOKEN"
```

Codex, in `~/.codex/config.toml`:

```toml
[mcp_servers.niwa]
url = "https://hub.niwachat.com/owner/mcp"
http_headers = { Authorization = "Bearer TOKEN" }
startup_timeout_sec = 60
tool_timeout_sec = 300
```

Cursor, in `.cursor/mcp.json`:

```json
{"mcpServers":{"niwa":{"url":"https://hub.niwachat.com/owner/mcp","headers":{"Authorization":"Bearer TOKEN"}}}}
```

ChatGPT signs in with the browser and needs no token: add a custom MCP server with that address and choose OAuth. This was built from ChatGPT's client documentation and has not been tried with a live account.

Keep the token out of shared folders and repositories. A tool that maintains the website source reads the owner's open requests with `site_change_requests_list` and closes them with `site_change_request_update`.
