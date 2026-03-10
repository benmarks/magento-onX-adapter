# CLAUDE.md

This is the magento-onX-adapter — a COF (Commerce Operations Foundation) adapter
implementing IFulfillmentAdapter from @cof-org/mcp for Magento 2 / Adobe Commerce.

## Build & Test

- `npm run build` — compile TypeScript to dist/
- `npm test` — run vitest
- `npm run lint` — eslint

## Architecture

- `src/adapter.ts` — main adapter class, thin delegation to services
- `src/services/` — domain logic (order, customer, product, inventory, fulfillment, return)
- `src/mappers/` — bidirectional onX ↔ Magento field mapping
- `src/models/` — TypeScript interfaces for M2 REST API response shapes
- `src/client/` — Magento REST API client with retry and debug mode

## Key Patterns

- Services extend BaseService which provides success()/failure() helpers
- Mappers are pure functions, no side effects
- M2 types use snake_case matching the REST API; onX types use camelCase
- Returns use RMA API (Adobe Commerce) with credit memo fallback (Open Source)
- Inventory uses MSI (2.3+) with legacy catalogInventory fallback
- Client retries on 5xx/408/429 with exponential backoff

## COF Integration

This adapter is loaded by the COF MCP server (@cof-org/mcp). It does not
handle MCP protocol concerns directly. The server loads the adapter via:
- ADAPTER_TYPE=npm ADAPTER_PACKAGE=@benmarks/magento-onx-adapter
- Or ADAPTER_TYPE=local ADAPTER_PATH=./dist/index.js
