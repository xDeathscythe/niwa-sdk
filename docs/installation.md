# Install Niwa on a website

Every installation needs the public store ID and the Hub address from **Install & billing**. Check for an existing Niwa widget first, including the WordPress plugin and the Shopify app. A page needs exactly one.

## Connect Framer, Webflow or Lovable

In **Install & billing → Connect your website**, select the platform and choose a published service. **Chat without a calendar** uses the standard storefront. For a booking site, check the service name and duration. **Copy embed** places one public script on your clipboard. Keep the private SDK archive and owner credentials out of the editor. Check for an existing Niwa installation first, especially on a site that uses the WordPress plugin or Shopify app.

| Platform | What the owner does |
| --- | --- |
| [Framer](https://www.framer.com/help/articles/how-to-add-custom-code/) | Open **Project Settings → Custom Code**. Add a script at the end of the body for all pages. Choose **Once** and paste the code. |
| [Webflow](https://help.webflow.com/hc/en-us/articles/33961357265299-Custom-code-in-head-and-body-tags) | In **Site settings → Custom code**, paste the script in **Footer code**. To open the calendar from an existing button, choose one without a destination. Under [Custom attributes](https://help.webflow.com/hc/en-us/articles/33961389460115-Custom-attributes), set the name to `data-niwa-booking` and the value to the **store ID** shown in **Check or remove**. The service ID belongs on the script. |
| [Lovable](https://docs.lovable.dev/integrations/build-with-url) | For an existing project, paste the snippet in the project chat and request a single site-wide footer installation. For a new project on an HTTPS Hub, choose **Lovable draft → Open Lovable draft**. Review the prefilled instructions in Lovable before sending them. The link uses public identifiers only. |

You need permission to edit custom code and publish on the chosen site. After saving, publish the site to its registered domain and run **Check installation**. Changing the selector in Niwa updates the instructions and compares the last result. Your published site keeps its existing code until you update it in the editor.

To remove Niwa, select the platform and service originally installed. Expand **Check or remove**. Match the script URL, `data-store` and, for a booking site, `data-service` before deleting that one script. Remove only the matching Webflow button attribute if you added it. Keep other scripts, destinations and calendars intact. Publish again and check the page in a fresh tab. A timed-out installation check alone cannot confirm removal.

## Native booking on a static site

Register the storefront origin in the workspace. Publish a native appointment service in **Catalog**, add future times and enable the widget in **Website Assistant**. Replace `https://hub.niwachat.com` only for another Hub, `studio` with the store ID and `intro` with the service ID. The optional button uses the same store ID.

```html
<button type="button" data-niwa-booking="studio">Book</button>
<script type="module" src="https://hub.niwachat.com/native-embed.js" data-store="studio" data-service="intro" data-locale="en"></script>
```

To mount in JavaScript with the installed package, use this entry point after the body exists.

```js
import { mountNativeVisitor } from '@niwachat/sdk/native-visitor'

const widget = mountNativeVisitor({
  base: location.origin,
  store: 'studio',
  workspaceBase: 'https://hub.niwachat.com',
  serviceId: 'intro',
  locale: 'en',
  analyticsConsent: false,
  referralConsent: false
})
```

The workspace supplies the theme, launcher label and greeting. It handles typed chat, staff handoff when enabled and appointment scheduling. Open **Install & billing** and choose **Check installation** to verify the registered page. If the launcher reports its booking service, the panel compares that ID with your selection. A warning shows both IDs when they differ. Older widgets and ordinary chat may report only the launcher. Open the calendar to confirm the service, duration and available times. You can stop before entering contact details.

Tracking starts off. With the visitor's explicit permission, add `data-analytics-consent="true"` for activity measurement or `data-referral-consent="true"` for agent credit. The corresponding JavaScript options are independent. Do Not Track or Global Privacy Control blocks both. Neither permission authorizes a booking.

## Install in a project

1. Download the archive from **MCP** or **Install & billing** and save it in the project root under the displayed name.
2. Copy the **Verify and install SDK** command shown beside it. It compares the file's SHA-256 with the digest of that release. Only a match starts `npm install`, with installation scripts off. If the digest differs, stop and download the file and the command again.
3. Preview, apply and check:

```sh
node node_modules/@niwachat/sdk/cli.js --store STORE_ID --base https://hub.niwachat.com --app auto
node node_modules/@niwachat/sdk/cli.js --store STORE_ID --base https://hub.niwachat.com --app auto --write
node node_modules/@niwachat/sdk/cli.js --store STORE_ID --base https://hub.niwachat.com --app auto --check
```

Use Node 24. Run the installer by this path. `npx niwa` can download an unrelated package with the same short name.

Add `--service SERVICE_ID` for a site that mainly takes appointments and `--mcp cursor`, `codex`, `claude`, `copilot` or `json` for the public shopping server. A second run recognizes the installation. If the layout is dynamic or the installer finds two candidates, it stops and you mount the [React component or the script](../sdk/README.md#add-it-by-hand) yourself. A Lovable export is a TanStack Start or a Vite project, and `--app auto` tells them apart.

If the site sends a content security policy, add the Hub and the hosts of your product pictures. Inline styles are not needed in current browsers. Voice also needs `blob:` in `script-src`.

```
script-src https://hub.niwachat.com; connect-src https://hub.niwachat.com; img-src https://hub.niwachat.com data: https://IMAGE_HOST; font-src https://hub.niwachat.com; media-src https://hub.niwachat.com
```

A single-page site calls `widget.setProduct(id)` when the route shows another product. `widget.destroy(true)` keeps the conversation if the same store mounts again at once. The React component does both.

Build and publish the site, then choose **Check installation** in the workspace.

To remove Niwa, repeat the original command with `--remove`, review it and add `--write`. Code that was reformatted or edited is left for you. The package itself stays installed.

## Verify the domain

On a hosted Niwa server open **Catalog → Domain verification → Set up verification**. Choose one method for the exact host shown in the panel.

- Add the displayed TXT record to the merchant's DNS. Check the full record name in the DNS console. Choose **Verify DNS** once the record is saved. Niwa also asks the domain's own name servers, so an older cached record does not hold up the check.
- Download `niwa-verification.json`. Publish it at `https://YOUR_HOST/.well-known/niwa-verification.json` as JSON, with a direct HTTPS response, and choose **Verify file**. The verification file is separate from the optional `niwa.json` discovery pointer.

For a Next.js or Vite project, save the downloaded file in the project root. With the owner's authorization, preview the public file placement and then repeat with `--write`.

```sh
node node_modules/@niwachat/sdk/cli.js --store studio --base https://hub.niwachat.com --site https://studio.example --verify-domain public
```

The installer checks the downloaded store ID, the exact site origin and the registration returned by the server. It preserves a different file at the destination. To undo this edit, keep the original download and use the same flags with `--remove --write`. For immediate withdrawal, use **Remove verification** in Catalog. This also turns off marketplace participation.

Keep the DNS record or file published for daily checks. Niwa retries a temporary outage after an hour. A missing or mismatched proof hides the offers on the next check. Each successful check renews the proof for 30 days. During an outage Niwa cannot continue listing past that deadline. Once a check reports a mismatch, restore the record or file and verify again.

A verified domain indicates control of the registered website. Merchant identity, fulfillment and payment approval are separate checks. Each host can be verified for one workspace at a time. The site widget and normal storefront checkout work independently of marketplace participation. The offline development directory uses local demo data without domain checks.

## Share selected public copy from a JavaScript site

Use this option when the registered homepage sends an empty HTML shell and JavaScript supplies its public content. The Hub prefers readable HTML and follows the verified site's access rules. You can skip this step if the page already provides its headings and paragraphs in the initial HTML.

1. In your own project, mark one public `main` or `article` on each chosen page. Set `data-niwa-public` to that page's exact path, including its leading slash. Keep the marker off account pages, checkout, private previews and personalized content. Exclude any private section with `data-niwa-private`.
2. Build the public site locally. Use the production output, typically `dist` for Vite or `out` for a Next.js static export. The optional preview uses the project's `playwright-core` and an installed Chrome or Playwright Chromium. Normal widget installation has no browser requirement.
3. Run the preview from the project root. Replace the sample store, registered HTTPS origin and paths below. Use one `--page` per route, up to eight. Without this flag only `/` is inspected. Use paths without queries or fragments.

```html
<main data-niwa-public="/services">
  <h1>Studio services</h1>
  <p>Consultations take 30 minutes.</p>
</main>
```

```sh
node node_modules/@niwachat/sdk/cli.js --store studio --site https://studio.example --snapshot public --preview-dist dist --page / --page /services
```

The installer runs the local build in a fresh offline browser. It supplies only project HTML, JavaScript and CSS. It has no merchant login and cannot load content through an API. Pages with a password field or an indexing restriction are excluded. The installer collects public headings, short text and action labels from the marked region. It skips forms, hidden content and Niwa widgets. Review every line of the JSON before saving it. Any visitor can read this file after you publish the site.

To save the reviewed copy, repeat the preview command with `--write --approve-snapshot REVIEW_ID` using the review ID printed by that preview. If the selected text or destination changes, preview again. Repeat the preview command with `--check` to compare the current build with the saved file. This operation is separate from installing the widget or adding a shopping MCP connection.

Rebuild and publish through your normal site release. Confirm the host serves `/.well-known/niwa-site.json` as JSON on the registered origin. Keep the file under 128 KiB. The file carries public text only. It grants no permission to edit the website or publish answers.

For removal, preview the following command without a build or browser. After reviewing the destination, repeat with the new `--write --approve-snapshot REVIEW_ID` and publish the site again. A changed or unrelated file is preserved.

```sh
node node_modules/@niwachat/sdk/cli.js --store studio --site https://studio.example --snapshot public --remove
```

## Let shopping agents find the store

A merchant who joined the marketplace can publish a pointer at `public/.well-known/niwa.json`. The widget already adds a discovery link to the page head. The pointer serves agents without JavaScript.

```sh
node node_modules/@niwachat/sdk/cli.js --store STORE_ID --base https://hub.niwachat.com --site https://shop.example --discovery public
```

Review it, add `--write` and make sure the build includes the hidden directory. `--remove --write` takes it away.

## Let a coding agent preview the installation

```sh
npm install -D @modelcontextprotocol/sdk@1 zod@4
node node_modules/@niwachat/sdk/cli.js --install-mcp --store STORE_ID --base https://hub.niwachat.com --app auto --mcp claude
```

The `preview_installation` tool reports paths, proposed edits and public settings. It cannot read other files or change the address, and it sends no source code to Niwa. With `--allow-write` the agent can apply one reviewed preview within five minutes.

[Public release metadata](https://hub.niwachat.com/sdk/mcp) is also an MCP server. `get_sdk_release` returns the version, digest and commands, and `check_sdk_archive` compares a digest.
