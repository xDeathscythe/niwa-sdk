# Storefront examples

Use Node 24 and the local Niwa server. Pick one folder and copy it to a new project. Put the packed `niwachat-sdk-0.1.84.tgz` directly beside that project's `package.json`. When working from the SDK source, run `npm ci` and `npm pack` in the client directory first. Both examples read only the public store ID and Niwa server origin.

| Project | Public settings | Storefront |
| --- | --- | --- |
| [Next.js](next/app/page.tsx) | NEXT_PUBLIC_NIWA_BASE and NEXT_PUBLIC_NIWA_STORE | Fetches the public catalog on the server and mounts the React assistant. The product links open the merchant's pages. |
| [Vite](vite/main.tsx) | VITE_NIWA_BASE and VITE_NIWA_STORE | Shares one browser widget with a React product list. A product click opens the assistant on that item. |

Copy the sample environment file to `.env.local`. The included settings point to the local Atelier 09 demo. From the example project run the following commands.

```sh
npm install
npm run build
npm start
```

Open the local address printed by the app. Choose a product in the assistant, add it to the cart and review the delivery quote before checkout. In Vite, `?product=cup` also opens a product directly.

For a product with options, Vite opens the whole group and waits for the shopper to select an offer. Next.js lists the exact offers under the product title. Use `niwa_offer` with an offer ID to preselect a variant without changing the merchant's existing `product` parameter.

## Preparing for Vercel

Use the chosen folder as the project root. Keep the package tarball available in the build context or change the dependency to your own authorized registry. Choose the matching framework and use the build script above. Configure the two public settings for that project with a reachable HTTPS Niwa origin and your public store ID. Register the deployed storefront origin with the merchant before testing. Leave owner links and private credentials on the Niwa server. These examples have no hosted backend or deployed Vercel integration.

## Site builders

[The footer snippet](builders/footer.html) works in a site-wide custom HTML slot. Replace the local address and demo ID before publishing. Use it once in Framer custom code, Webflow footer code, or a WordPress footer hook on a Blocksy site. Avoid adding a second widget to sites already using the Niwa plugin.

[The Framer component](builders/Framer.tsx) is an alternative when the project can resolve the installed package. Set its public defaults before using it. Check the published page on your registered domain. Editor previews can have a different origin. Neither approach grants analytics consent.
