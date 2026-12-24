# Product options in the SDK

A concrete offer has one stable product ID, price and available quantity. Every product checkout, referral, order and refund uses the specific productId. Product groups are for presentation and cannot be ordered. Flat products retain their existing contract.

In **Catalog**, add a listing and select **This is one combination of product options**. Set a group ID, the options and a unique offer ID. Save the listing. Use **Add combination** to keep the option names and enter a different choice. Enter the price and stock for each combination. A public SKU appears in the widget and directory. Omit any private identifier.

For seller MCP, pass the full offer to `put_product`. The optional `variant` field identifies a group and this offer’s particular options. Prices are integer minor units.

```json
{"id":"cup-blue-250","title":"Dune cup","price":3200,"stock":5,"published":true,"variant":{"groupId":"dune-cups","options":[{"name":"Glaze","value":"Blue"},{"name":"Volume","value":"250 ml"}],"sku":"B250"}}
```

groupId uses the same syntax as an SDK product ID. Keep names and values in the merchant's own language. Use one to six distinct option names per group. Names and values are trimmed, must be nonempty, and may each use up to 80 characters. SKU is optional and can use up to 100 characters. A group shares the same axes. Each complete option combination is unique in its group. The same merchant cannot reuse a native SKU. An offer’s options and SKU are fixed from the first save, including in drafts. Create another offer for a different combination. A groupId alone must never silently pick the first offer. Display a specific selection before checkout.

To link directly to a choice, use the URL returned by Niwa. The widget recognizes `niwa_offer`. Try the [18 cm demo](http://127.0.0.1:4317/store/field?niwa_offer=ridge-18). A widget question can carry the currently selected offer ID. For recognized price or stock questions in local mode, Niwa displays the selected name, price and stock status from the catalog. The language model can misread a question about a different product. Check the item name in the reply. The buyer guide explains `list_variants`, exact option filters and delivery quotes.

For WordPress or Shopify exports use an explicit product:variant ID such as 101:202 for one specific choice, or a single numeric ID for a simple product. Choose at most 20 exact offers per selection. The feed uses the literal 101:202 as id, the numeric parent string 101 as variant.groupId, the parent product name as title and the exact option-specific URL and amount. The SDK maps both IDs into the merchant namespace. A grant cannot expand to other choices. Unavailable choices go in withdrawn under the same composite ID. Never infer consent to share a variant that was not selected. Imported products always use their original checkout.
