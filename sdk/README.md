# niwa-ai

Add the Niwa sales assistant, catalog, checkout and booking to an existing site, or call the public storefront API from your own interface. The package contains no merchant credentials. Orders, settings and billing live in the merchant's Niwa workspace.

## Install

```sh
npm install niwa-ai
```

To verify a file yourself, download the archive and the matching **Verify and install SDK** command from **MCP** or **Install & billing** in the workspace. The command compares the file's SHA-256 with the digest of that release and stops on a difference.

Then run the installer from the project root with Node 24:

```sh
node node_modules/niwa-ai/cli.js --store STORE_ID --base https://hub.niwachat.com --app auto
```

It prints the store, the detected framework and the proposed edits. Repeat it with `--write` to apply, `--check` to verify and `--remove --write` to undo.

Always use that path. The package installs a command called `niwa`, and `npx niwa` without this package present downloads an unrelated package with the same short name.

| Flag | What it does |
| --- | --- |
| `--app auto` | Detects the framework. Run it inside one app of a monorepo. |
| `--app next` | One App Router root layout with a single JSX `html` and `body`. |
| `--app tanstack` | A React document in `src/routes/__root.tsx` or `.jsx`. |
| `--app vite`, `html`, `sveltekit`, `cra` | `index.html`, `src/app.html` or `public/index.html`. |
| `--html FILE` | One HTML file inside the project. |
| `--service ID` | The same chat for a site that mainly takes appointments. Booking buttons open the calendar of this service. |
| `--mcp cursor`, `codex`, `claude`, `copilot`, `json` | Adds the public shopping server to that client's project configuration. |
| `--discovery DIR --site ORIGIN` | Places a pointer to the public merchant profile. |
| `--install-mcp` | Runs a local MCP server that previews the installation. Needs `@modelcontextprotocol/sdk@1` and `zod@4`. `--allow-write` also lets it apply a reviewed preview. |

The installer reads source without running it, refuses paths outside the project and keeps a customized Niwa installation as it is. See the [installation guide](https://hub.niwachat.com/sdk/install.md) for site builders, the marketplace listing and removal.

## Use a ChatGPT plan

Niwa can answer with the store owner's own ChatGPT plan. The command comes from **Settings, AI connection** in the workspace, with a one-time code:

```sh
npx niwa-ai chatgpt --code CODE
```

The program signs in to ChatGPT in the browser, keeps the sign-in in a file that only this user can read, and sends Niwa's requests to OpenAI while it runs. Start it again with `npx niwa-ai chatgpt`, end the sign-in with `--sign-out`. `--help` lists the rest.

It can also run inside a Node.js server that stays up:

```js
import {startChatGPT} from 'niwa-ai/chatgpt'
const niwa=startChatGPT({file:'/srv/niwa/chatgpt.json'})   // {stop, done}
```

It sends two requests only, `POST /v1/responses` and `GET /v1/models` at `api.openai.com`, and refuses anything else that Niwa might ask for. The [guide](https://hub.niwachat.com/sdk/chatgpt.md) explains how to move the sign-in to a server.

## Start a new website

`create` writes a complete site with content in Sanity, languages, search data, redirects, a contact form, Markdown for agents, coding rules and skills. Niwa is part of it.

```sh
node node_modules/niwa-ai/cli.js create ../my-site --framework next --store STORE_ID
```

`create --help` lists the frameworks. `--store` can be left out. `cd ../my-site`, `npm install` and `npm run dev` show it with example content. `npm run setup` connects a Sanity project.

## Add it by hand

React 18 or later, once at the root of the app:

```tsx
import { Niwa } from 'niwa-ai/react'

<Niwa base="https://hub.niwachat.com" store="STORE_ID" />
```

Any page, once before `</body>`:

```html
<script defer src="https://hub.niwachat.com/embed.js" data-store="STORE_ID"></script>
```

To keep the chat open inside the page, add `<div id="store-chat"></div>` where it belongs and set `data-target="#store-chat"` on the script. In JavaScript or React, pass `target: '#store-chat'`. The selector must match an element on the page. If it is missing, no chat appears.

On a site that mainly takes appointments, name the service: `NiwaAppointments` from `niwa-ai/native-react` with `workspaceBase`, `store` and `serviceId`, or the `native-embed.js` module with `data-service`. It is the same chat.

```js
import { createNiwa, mountNiwa, offerName, priceLabel } from 'niwa-ai'

const options = {base:'https://hub.niwachat.com', store:'STORE_ID'}
const api = createNiwa(options)
const {products} = await api.catalog()
for (const product of products) console.log(offerName(product), priceLabel(product, 'de-DE'))

const widget = mountNiwa({...options, locale:'de-DE', labels:{launch:'Niwa fragen'}})
await widget.open('cup')
widget.setProduct('bowl')  // a client-side route now shows another product
widget.destroy(true)       // the same store mounts again at once: the conversation continues
widget.destroy()           // remove the chat
```

`createNiwa` needs no DOM and works in Node. The storefront origin must match the one registered in the workspace.

With a content security policy, add the Hub to these directives. The chat needs no inline styles in current browsers, and the last source is where your product pictures are:

```
script-src https://hub.niwachat.com; connect-src https://hub.niwachat.com; img-src https://hub.niwachat.com data: https://IMAGE_HOST; font-src https://hub.niwachat.com; media-src https://hub.niwachat.com; frame-src 'self' https://hub.niwachat.com
```

`frame-src` is for the owner's chat beside the website; `'self'` in it shows the website in its real narrower width.

With the npm package the files come from your own site, so `script-src` and `font-src` need `'self'` there. Voice also needs `blob:` in `script-src`. `require-trusted-types-for 'script'` is not supported.

In React, inline `cart`, `onBook`, `labels` and `measurement` are safe: the chat mounts again only when their content changes.

## Entry points

| Import | Use |
| --- | --- |
| `niwa-ai` | `createNiwa`, `mountNiwa`, `offerName`, `priceLabel`, `groupOffers` |
| `niwa-ai/react` | `Niwa` and `NiwaDashboard` |
| `niwa-ai/native-react`, `/native-visitor` | The chat for one service |
| `niwa-ai/content`, `/site-content` | Published articles, and texts, links and images the owner edits from chat |
| `niwa-ai/server` | Catalog and chat with a server key |
| `niwa-ai/chatgpt` | `startChatGPT` for a Node.js server that answers with the owner's ChatGPT plan |
| `niwa-ai/owner-link` | Sign-in link for the owner, created by your backend |
| `niwa-ai/agency`, `/appointments` | Site-owned topics and scheduling handlers |

Call `ownerLink({base,store,token})` only in an authenticated backend route that has checked that the account owns the store. Read the grant from a secret manager, answer with a 303 redirect and keep the address out of logs and caches.

## After the plan ends

A store that sells or takes bookings keeps working for 14 days after its trial or paid period. After that `api.catalog()` still returns the catalog, with `service: 'ended'` and `widget.on: false`, so your own product pages keep working and the assistant hides itself. Chat, tracking, new checkouts and new bookings answer with HTTP 402. A renewed plan restores the same installation.

## Behavior

### Language and appearance

The widget takes its language from `locale`, then the merchant's setting, then the page. Its controls cover 16 languages. Override labels with the keys in `index.d.ts`. Themes, launcher, position and avatar come from **Website assistant** and are read on load and on each opening. Use `imageAlt` of an offer as the alt text of your own product card.

### Voice on the storefront

The call control appears when the merchant enables voice and the store advertises it in `widget.voice`. Dictation requires the local speech runtime. Use a secure browser context with microphone permission. Realtime calls use WebRTC and offline speech uses Web Audio. If the page has a content security policy, allow the bundled audio worklet to load from a blob URL. Shoppers can continue typing if voice is unavailable.

Both controls ask permission before capture. **Dictate a message** transcribes one utterance and appends it to the editable draft. The shopper sends it manually. **Call Niwa** sends each spoken question into the current chat and shows the transcript and product suggestions there. Mute releases the microphone. Unmute requests it again. The timer respects the store's limit, up to three minutes. Leaving the widget, hiding the page, switching to staff, opening a form or entering checkout ends the call.

A caller can ask Niwa to update the cart, show a page or open a booking calendar. The widget shares the same page and cart context as text chat. The shopper confirms the booking or order on screen. Offline speech goes to the store's Niwa server for transcription. Realtime audio streams to OpenAI, or to Fish Audio when the merchant chose it, with the caller’s consent. If no WAV is supplied, the client can use a matching local browser voice. The written reply remains available without audio.

For a custom interface, pass the same `client` object as in chat to `voiceStart` for realtime calls or to each local `voiceTurn` for calls. Leave it out for dictation. Apply each event’s `actions` only once in sequence, and send the updated `client` as the fifth argument of the next `voicePing` after a cart change. The Hub waits for this update before offering more cart actions.

Select a spoken language for short questions, or leave automatic recognition on. The choice applies to the call or dictation session. Custom interfaces pass `auto` or a language tag as `locale`. The recognition model can make mistakes. Confirm the exact selection and price in the interface.

While the widget is visible and a voice session is active, the client checks permission every 15 seconds in local mode and every two seconds during a Realtime call via `api.voicePing(callId)`. It waits for any pending check before sending another. If the check fails or the page becomes hidden, the client ends the session and releases the microphone. Custom interfaces should follow the same behavior.

For Realtime calls, check `widget.voice.realtime`, disclose microphone streaming to OpenAI and obtain consent before opening a WebRTC audio peer. Include its offer SDP in `voiceStart`, then apply the returned SDP answer. Use `voicePing(callId, signal, after)` to read call events after the last sequence number. Use local dictation only when `widget.voice.local` is true.

`widget.voice.fish` announces calls over Fish Audio. Send `origin: location.origin` instead of an SDP offer. The answer holds `setup` with a one-time token. `createVoiceSocket` in `voice-fish.js` opens the socket with it: pass its `reports()` as the fourth argument of `voicePing` and give the returned `commands` to `carry()`. A content security policy then needs `wss://api.fish.audio` in `connect-src`.

For a custom local interface, keep the same client instance throughout. Call `api.voiceStart({locale,mode,consent:true})` after permission, with mode `call` or `dictate`. Send one utterance per `api.voiceTurn({callId,pcm,productId,signal})`. PCM must be standard base64 of mono 16-bit signed little-endian audio at 16 kHz, lasting 0.3 to 20 seconds. The client generates a new turn ID. Wait for each response and finish playback before resuming capture. An empty transcript means the shopper can try again. Release microphone tracks and call `api.voiceEnd(callId)` on every exit.

### Staff replies

When the merchant enables handoff, shoppers can choose **Talk to a person**. The owner is told in the private Telegram or WhatsApp chat connected to the workspace, and by email through the store's own mailbox. After the first message or request, the visible widget checks for staff replies every three seconds. Closing the panel or hiding the tab pauses checks. Reopening the panel resumes the conversation on that page. Staff replies appear in the conversation log and are announced to screen readers. The storefront API offers `handoff()` and `replies(after)` on the same client instance. Keep the numeric cursor from the last reply to request the next batch.

### Merchant forms

When a connected merchant enables a form under Contacts, **Contact** opens that form. Without a configured form the shopper can leave an email. Depending on the merchant’s settings, the widget also offers the form on opening the panel, after a delay, after a shopper message or on a structured request from the assistant. A customer must agree before starting. Each submitted answer is saved separately, so closing an unfinished form leaves earlier answers with the store. Contact permission does not enroll anyone in marketing or analytics.

For a custom interface, call `api.leadStart({consent:true,locale})` after permission. Render only the returned question. Submit its ID and a string answer, or an array of option values for a multiple-choice field, using `api.leadAnswer({consent:true,locale,questionId,answer})`. Use the same client for `api.leadStatus({consent:true,locale})`. Handle validation errors in the response and follow the server's next question until `completed` is true.

An appointment question offers published Niwa services. If the merchant's service IDs match, the list is restricted to those services. Otherwise shoppers choose manually. After explicit confirmation, use `api.book` with `forLeadForm:true` and send the confirmed booking ID as the answer. A booking and the form submission are separate operations. Retry the answer with the existing booking ID.

### Activity data

Once a visitor uses the chat or cart, the widget keeps the last 12 messages and the cart in this tab for up to 12 hours of inactivity. Each workspace and store gets a separate session. Set `sessionStorage: false` or add `data-session-storage="false"` to the embed to disable this on a site that requires prior permission. This does not sign the visitor up for cart reminders or analytics.

External conversion reporting is optional. Pass `measurement.ga4` as `{consent:true,clientId}` or `measurement.meta` as `{consent:true,browserId}` only after granting that specific purpose and local analytics. Niwa reads no tracking cookies. For a custom client, await `api.track('page_view')` before actions and `api.withdrawMeasurement()` on withdrawal. The same options work on both React components. 

Activity tracking defaults to off. Pass `analyticsConsent: true` only after the shopper grants analytics permission. In React use `analyticsConsent={permissionGranted}`. In the classic embed add `data-analytics-consent="true"` only after consent. Referral and contact permission are independent. To stop tracking, unmount the widget and mount it again without the option, or change the React prop. This creates a fresh session.

With permission the widget tracks page views, including changes to the pathname in a single-page app. Before chat starts, the same tab can reuse the visit ID for 30 minutes between loads. The widget records a 10-second visit and a scroll past halfway once per page. For the 20-second article signal, mark the document with `data-niwa-page-type="article"` or use BlogPosting structured markup on the article.

Events include a random session ID and a separate event ID. The widget reads the public pathname and the campaign labels `utm_source`, `utm_medium`, `utm_campaign`, `utm_term` and `utm_content`. Use only nonpersonal labels and paths. For ad attribution, set `measurement.clickIds` to `{consent:true}` or add `data-click-id-consent="true"` only with separate permission. Page views may then include one supported ad click ID. The widget does not send cookies, full query strings or fragments.

### Shopper actions

- The widget prompts before sending a `niwa_ref` referral. Set `consent={false}` to disable it. Supply `true` only if the shopper already agreed. Contact permission requires its own checkbox.
- Display live product details with `api.product(id)`. Native stock is checked by the server. Imported offers link to the merchant. The server calculates amounts in minor currency units. Never collect card data in a widget or chat.
- A cart leads to the server's checkout review. The catalog exposes `delivery.pickup` and `delivery.zones`. Use `{method:'pickup'}` or `{method:'ship',country:'DE'}` for a supported country. The SDK needs no name or street address to quote shipping. Amounts are in minor units. The store sets shipping and the tax rate on goods.
- For a client supporting remote MCP, merge the shopping server configuration printed by the installer into its settings. Keep seller credentials out of the shopping client.

### Appointments and payment

The widget shows the service price, available times and local time zone. A link such as `?product=workshop&slot=2030-06-01T10:00:00.000Z` can preselect an available time. The shopper enters an email and chooses **Confirm booking** for a free service or **Hold this time for payment** for a paid service.

For a paid appointment, **Review checkout** opens the store’s review page in a new tab. After payment, the shopper returns to the original tab and chooses **Check payment**. Keep the original page open. The mounted widget remembers the hold if the panel closes, and clears its local state on reload.

For a custom interface, use `api.catalog()` for the current service and its appointment options. Show the times from `api.slots(productId)`. When `commerce.bookingMeet` is true and the service is free, ask the visitor to confirm that Google Calendar may send a Meet invitation to the email shown. Leave the checkbox unchecked. Only send `meetConsent: true` after explicit confirmation. Other appointment emails use the separate optional `bookingUpdates` choice.

```js
// Use the same service and settings you displayed to the visitor.
function reviewedRequest({service, commerce, slot, email, meetCheckbox}) {
  const needsMeet = commerce?.bookingMeet === true && service.price === 0
  if (needsMeet && !meetCheckbox?.checked) throw Error('Confirm the Google Meet invitation first.')
  return {
    productId: service.id, slot, email, requestId: crypto.randomUUID(),
    expectedTotal: service.price,
    ...(needsMeet && {meetConsent: true})
  }
}
const request = reviewedRequest({service, commerce, slot, email, meetCheckbox})
const booking = await api.book(request)
```

Use the integer catalog price in minor currency units. Free bookings can omit `expectedTotal`. Include `visitId` only after referral consent. For a lead form, add `forLeadForm: true` and keep the same client instance.

| Booking status | What to do |
| --- | --- |
| `pending_payment` | Show `checkout.total`, `checkout.currency` and `checkout.expiresAt`. Link to the SDK-validated `checkout.url` with `target="_blank" rel="noopener noreferrer"`. On a status check, replay `await api.book(request)` unchanged. Even an approved checkout can still be awaiting payment. |
| `confirmed` | Show confirmation. For a lead form, send the booking ID as the answer now. |
| `cancelled` or `expired` | Ask the shopper to choose a time again. Generate a fresh request ID only when they submit a new booking. |

Reuse the original request after a network error. For HTTP 409 with code `booking_consent`, reload the catalog and clear the checkbox before another review. Never retry by adding consent automatically. If the price or time changes, refresh the service and its slots and ask the shopper to review them again. Keep payment details out of the widget.

### Saved carts

An enabled merchant can offer **Save cart** for a nonempty native cart. The shopper selects one available reminder channel and checks a separate permission box. This permission never enables analytics or marketing.

The widget follows quantity changes in sequence. Removing the final item cancels reminders. **Stop reminders** stays available while edits are pending and when a saved quote has expired. Stopping returns the shopper to ordinary pricing.

A reminder link uses a private, single-use fragment. Load the classic script early so it strips the fragment before later page scripts. A manually mounted widget removes it at mount. Keep reminder links out of analytics, support logs and shared screenshots. The widget requests the current catalog and quote, keeps the exact available offers, and focuses the cart for review. An unavailable link leaves the local cart intact. The shopper still decides whether to proceed.

For a custom cart, use the same `createNiwa` instance throughout the session.

| Action | Call |
| --- | --- |
| Save after opt-in | `await api.saveCart({items,locale,consent:true,email})` or pass `phone` instead of `email` |
| Sync changes | `await api.updateCart(items)`, including an empty array for cancellation |
| Cancel | `await api.stopCart()` |
| Redeem a private link | `await api.restoreCart(token)` returns `items`, `changed` and `expiresAt` |

After a successful save or restore, `api.savedCartActive` becomes true. The client adds its own session to quotes and checkout, then stops adding it after cancellation. Check each restored product ID against the current catalog. Use the server totals and show any `discount` and `shippingDiscount` as reductions. The subtotal and shipping charge are before discounts. Tax is already adjusted.

### Product options

Each purchasable offer has a distinct `id`, price and stock status. Use `groupOffers(products)` to arrange related offers by `variant.groupId`. A standalone item forms its own group. Use `offerName(product)` for a cart label that includes the merchant's option names and values.

Calling `widget.open(groupId)` opens the option picker with no selection. Choosing one option narrows the remaining choices to valid combinations. The widget shows the exact price, stock status, SKU if supplied and product link once the shopper finishes selecting. Imported offers keep the source store's link and checkout. For a custom cart, send the chosen offer ID to `quote` and `checkout`. Group IDs are only for display. To answer questions about a selected product in a custom interface, call `api.chat(message, offer.id)`. Omit the second argument when selection is incomplete. The widget passes the selected ID automatically.

Calling `widget.open(offerId)` displays that specific choice. A deep link with `niwa_offer` selects the corresponding offer when the widget first opens. It takes precedence over the generic `product` parameter and preserves routing parameters on the merchant site. A shopper must still add the item and review the order.

### Order review

In a custom cart, show the returned quote and wait for the shopper to continue. Keep one request ID for retries of the same checkout. If the server returns HTTP 409, refresh the catalog and quote, then let the shopper review the change before trying again with a new ID.

```ts
const cart = {items:[{productId:'cup',quantity:1}],delivery:{method:'pickup' as const}}
const quote = await api.quote(cart)
const {subtotal,shipping,tax,total,currency} = quote
const requestId = crypto.randomUUID()
// On the shopper's click
const order = await api.checkout({...cart,expectedTotal:total,requestId})
// Display order.url to open the buyer review.
```

### Prompts and page tests

Welcome, idle, product, cart and exit prompts follow the merchant's settings and run on local timers. With analytics consent the SDK reports impressions, opens and clicks, never the text. For A/B tests use the same SDK on both pages. The widget assigns a visitor only with `analyticsConsent: true`, and never in frames, on private pages or when Do Not Track or Global Privacy Control is on. A custom interface calls `await api.enterPage(await api.catalog())` once per page and stops rendering when the result is true.

## Workspace inside your admin

```tsx
import { NiwaDashboard } from 'niwa-ai/react'

<NiwaDashboard base="https://hub.niwachat.com" store="STORE_ID" />
```

Use it on a private admin route of the registered site. The operator of the Hub enables embedding. The owner signs in and approves each session in a separate Niwa window. It lasts 20 minutes. Choose a screen with `page` and `tab`, for example `page="settings" tab="1~gcal"` or `page="commerce" tab="catalog"`. Billing, credentials and new connections open in Niwa.

If a consent banner covers the launcher, put `data-niwa-check-pending` on it while it is open. The owner's installation check then waits up to 90 seconds.

## Development

`npm test` rebuilds `embed.js` and `native-embed.js` from `src/` and runs the tests with a local Chrome. Set `NIWA_BROWSER=msedge` for Edge.
