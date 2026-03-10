# magento-onX-adapter Design

## Summary

A TypeScript adapter implementing `IFulfillmentAdapter` from `@cof-org/mcp` for Magento 2 / Adobe Commerce. Follows the COF adapter template pattern established by VirtoCommerce's `vc-onX-adapter`. Ports and restructures logic from the existing `magento2-onx-mcp` standalone MCP server into the pluggable adapter architecture.

Version: 0.2.0

## Decisions

- **Dependency**: `@cof-org/mcp` from npm (v0.5.1+) as runtime dependency
- **Auth**: Bearer token (primary) + OAuth 1.0a (secondary/optional)
- **Structure**: Rename `tools/` → `services/`, `types/` → `models/`, keep `mappers/` and `client/`
- **Docs**: README + LIMITATIONS.md + CLAUDE.md (expand later)
- **Version**: Start at v0.2.0 (continuity from magento2-onx-mcp v0.1.0)
- **Approach**: Clean rewrite following COF adapter template, porting existing Magento logic

## Architecture

```
COF MCP Server (@cof-org/mcp)
  └── MagentoFulfillmentAdapter implements IFulfillmentAdapter
        ├── MagentoClient (REST API, bearer + OAuth 1.0a, retry, debug)
        ├── mappers/ (bidirectional onX ↔ Magento field mapping)
        ├── services/ (domain logic per entity)
        └── models/ (TypeScript interfaces for Magento API shapes)
```

The adapter does not handle MCP protocol concerns. The COF server handles tool registration, schema validation, and MCP transport. The adapter only implements the `IFulfillmentAdapter` interface.

## Project Structure

```
magento-onX-adapter/
├── src/
│   ├── adapter.ts              # MagentoFulfillmentAdapter implements IFulfillmentAdapter
│   ├── index.ts                # Default + named exports for factory loading
│   ├── types.ts                # AdapterOptions, ErrorCode enum, STATUS_MAP
│   ├── client/
│   │   └── magento-client.ts   # REST client (bearer + OAuth 1.0a, retry, debug mode)
│   ├── mappers/
│   │   ├── order-mapper.ts     # M2 Order ↔ onX Order
│   │   ├── product-mapper.ts   # M2 Product ↔ onX Product
│   │   ├── product-variant-mapper.ts
│   │   ├── customer-mapper.ts  # M2 Customer ↔ onX Customer
│   │   ├── inventory-mapper.ts # MSI / legacy stock ↔ onX InventoryItem
│   │   ├── fulfillment-mapper.ts # M2 Shipment ↔ onX Fulfillment
│   │   ├── return-mapper.ts    # RMA / credit memo ↔ onX Return
│   │   └── filter-mappers.ts   # onX query filters → M2 searchCriteria
│   ├── services/
│   │   ├── base.service.ts     # Abstract base with success()/failure() helpers
│   │   ├── order.service.ts
│   │   ├── customer.service.ts
│   │   ├── product.service.ts
│   │   ├── inventory.service.ts
│   │   ├── fulfillment.service.ts
│   │   ├── return.service.ts
│   │   └── index.ts
│   ├── models/
│   │   ├── order.ts
│   │   ├── product.ts
│   │   ├── customer.ts
│   │   ├── inventory.ts
│   │   ├── shipment.ts
│   │   ├── return.ts
│   │   └── index.ts
│   └── utils/
│       └── type-guards.ts
├── tests/
│   └── adapter.test.ts
├── docs/
│   └── plans/
├── .env.example
├── .gitignore
├── CLAUDE.md
├── LIMITATIONS.md
├── README.md
├── package.json
├── tsconfig.json
└── eslint.config.js
```

## Data Flow

### Query (e.g. getOrders)

```
COF Server calls adapter.getOrders(input: GetOrdersInput)
  → OrderService.getOrders(input)
    → filterMappers.mapOrderFilters(input) → M2 searchCriteria
    → MagentoClient.get("/orders", searchCriteria)
    → orderMapper.toOnx(magentoOrder) → onX Order
  → return { success: true, orders: [...] }
```

### Action (e.g. createSalesOrder)

```
COF Server calls adapter.createSalesOrder(input: CreateSalesOrderInput)
  → OrderService.create(input)
    → orderMapper.toMagento(input.order) → M2 order payload
    → MagentoClient.post("/orders", payload)
    → orderMapper.toOnx(response) → onX Order
  → return { success: true, order: {...} }
```

## Magento Client Enhancements (vs v0.1)

- Retry with exponential backoff: configurable attempts (default 3), backs off on 5xx/408/429, respects Retry-After headers
- Debug mode: `debugMode` config flag logs request/response to stderr
- Health check: `GET /rest/V1/store/storeConfigs` during `connect()`

## Error Handling

- `ErrorCode` enum: `CONNECTION_FAILED`, `AUTHENTICATION_FAILED`, `NOT_FOUND`, `INVALID_REQUEST`, `API_ERROR`, `TIMEOUT`
- Services use `base.service.ts` `success()`/`failure()` helpers matching `FulfillmentToolResult<T>` from `@cof-org/mcp`
- `MagentoApiError` at client level, wrapped into `AdapterError` at service layer

## Platform Differences

- Returns: Adobe Commerce uses RMA API; Open Source falls back to credit memos
- Inventory: MSI (2.3+) primary, legacy catalogInventory fallback
- Both paths handled in their respective services

## Configuration

Via `ADAPTER_CONFIG` JSON env var:

```json
{
  "apiUrl": "https://your-store.example.com",
  "authMethod": "token",
  "accessToken": "your_integration_token",
  "storeView": "default",
  "storeCurrency": "USD",
  "apiVersion": "V1",
  "timeout": 30000,
  "retryAttempts": 3,
  "vendorNamespace": "m2",
  "debugMode": false
}
```

OAuth 1.0a (secondary):
```json
{
  "apiUrl": "https://your-store.example.com",
  "authMethod": "oauth",
  "oauthConsumerKey": "...",
  "oauthConsumerSecret": "...",
  "oauthAccessToken": "...",
  "oauthAccessTokenSecret": "..."
}
```

## COF Server Integration

```bash
ADAPTER_TYPE=npm
ADAPTER_PACKAGE=@benmarks/magento-onx-adapter
ADAPTER_CONFIG='{"apiUrl":"...","accessToken":"..."}'
```

## Compatibility

- Magento Open Source 2.4.x
- Adobe Commerce 2.4.x
- Adobe Commerce as a Cloud Service (ACCS)
- Mage-OS
