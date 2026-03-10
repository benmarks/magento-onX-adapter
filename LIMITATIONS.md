# Limitations

Known limitations of the Magento onX adapter.

## Order Creation — Admin API Pricing Bypass

The `create-sales-order` tool uses Magento's admin POST `/orders` endpoint, which bypasses the cart pricing pipeline. This means:
- `unitPrice` is required on every line item (prices are not calculated from catalog)
- Discount rules, tier pricing, and cart price rules are not automatically applied
- Tax calculation is manual (pass `orderTax` explicitly)

## Order Updates — Limited Mutation Support

Magento 2 has limited order update capabilities via REST:
- **Supported:** hold/unhold, comments/notes, billing address updates
- **Not supported:** modifying line items, changing shipping address, adjusting totals on existing orders
- Status changes beyond hold/unhold require the order to transition through its natural lifecycle

## Returns — Platform Differences

- **Adobe Commerce:** Uses the native RMA (Return Merchandise Authorization) API with full lifecycle tracking
- **Magento Open Source:** Falls back to credit memos, which provide refund functionality but lack RMA-specific features (return labels, condition tracking, resolution workflow)
- The adapter auto-detects which platform is available by attempting the RMA endpoint first

## Inventory — No Reservation API

- Inventory queries use MSI (Multi-Source Inventory) for M2 2.3+ with fallback to legacy catalogInventory
- There is no REST API for inventory reservations — this is an internal M2 mechanism
- Available quantity from MSI does not account for pending reservations in all cases

## Fulfillments — Status Granularity

- Magento shipments are always mapped to status "shipped" — M2 does not track granular fulfillment states (in_transit, delivered, etc.)
- Delivery tracking requires external carrier integration

## Pagination

- Magento uses page-based pagination (currentPage/pageSize), not cursor-based
- The `skip` parameter is converted to page numbers — non-aligned skip values are rounded to the nearest page boundary
- Example: skip=15, pageSize=10 maps to page 2 (offset 10), not offset 15

## Configurable Product Variants

- Fetching variants by `productIds` requires per-parent API calls to `/configurable-products/{sku}/children`
- This creates an N+1 query pattern — performance degrades with many parent products
- Direct variant lookup by SKU or ID avoids this overhead
