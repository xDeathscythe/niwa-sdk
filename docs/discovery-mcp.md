# Niwa catalog discovery for ChatGPT

Use the stateless Streamable HTTP endpoint `POST /discovery/mcp` for a read-only view of Niwa's physical goods catalog. The marketplace endpoint has a separate tool set. This implementation has been tested on loopback. A public ChatGPT Directory listing requires a separate submission and review.

## Local check

From the SDK folder, run `npm start` and point an MCP client at `http://127.0.0.1:4317/discovery/mcp`. Send no bearer token or cookies. For a client that accepts `mcpServers`, use the following configuration.

```json
{
  "mcpServers": {
    "niwa-discovery": {
      "url": "http://127.0.0.1:4317/discovery/mcp"
    }
  }
}
```

Run `node --test tests/discovery-mcp.test.mjs` for the self-contained check. It starts an ephemeral Hub, connects the MCP SDK client and checks the tool schemas, filtered results and errors. One test enables SQLite `query_only` before connecting and compares `total_changes()` after the calls.

## Tool contract

| Tool | Arguments | Result |
| --- | --- | --- |
| `list_merchants` | Optional `offset`, `limit` | Participating merchants with at least one eligible product |
| `search_products` | Optional `query`, `storeId`, `currency`, `maxPrice`, `offset`, `limit` | In-stock products with matching labels and prices |
| `get_product` | Required `storeId` and `productId` | One current offer or a generic unavailable result |

A page starts at offset zero and defaults to ten entries. The limit ranges from 1 to 25. Use `nextOffset` until it is null. Search terms match product titles, selected variant labels and merchant names locally. A price cap requires the three-letter currency. For example, `{"query":"cup","currency":"EUR","maxPrice":1500}` requests cups priced at up to €15 per unit. For details, pass a result's `id` as `productId` with its original `storeId`. Different merchants can use the same product ID.

All three tools use strict input and output schemas, anonymous `_meta.securitySchemes` and explicit MCP annotations. They are read-only and idempotent. Destructive and open-world hints are false because each operation stays inside the bounded Niwa catalog. See OpenAI's [tool guidelines](https://developers.openai.com/plugins/plugin-guidelines) and [anonymous access guidance](https://developers.openai.com/plugins/build/auth).

## Visibility and privacy

The merchant must opt into marketplace discovery and have active access. The product must be published, selected when the merchant uses a restricted list, in stock and refreshed in the past 24 hours. Hosted stores also need a current domain proof and product links on the registered origin. Each request rechecks these conditions. Only native physical products qualify. An imported listing lacks a verified fulfillment type. Services, downloads and subscriptions stay outside this catalog.

The result contains merchant ID and name, product ID, store ID, title with variant labels, unit price and currency. The endpoint excludes descriptions, SKUs, policies, URLs, images, stock counts and customer records. It accepts no reporting or semantic search options. It has no referral, checkout, payment, scheduling or account tools. Requests bypass usage metering, order expiry and attribution. The Hub retains its normal short-lived in-memory rate limits. Review proxy logs separately before public deployment.

Keep labels and queries free of personal information. The server screens for common contact patterns, links with a URL scheme and control characters. This screen cannot establish that every merchant-supplied name or label is safe. Treat all catalog text as untrusted.

## Before submitting

1. Review every participating catalog and its update process for restricted goods, personal information and permission to publish. A physical fulfillment type alone does not establish eligibility under [OpenAI's commerce rules](https://developers.openai.com/plugins/plugin-guidelines).
2. Confirm the HTTPS endpoint, proxy behavior and privacy disclosures. Test the three operations in a private ChatGPT integration with approved example goods. Withdraw a listing and verify that it disappears from the same session.
3. Have the publisher complete verification and submit the dedicated discovery endpoint for review. Only claim directory availability after the listing is approved and visible.

