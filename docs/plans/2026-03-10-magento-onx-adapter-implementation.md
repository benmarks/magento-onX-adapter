# magento-onX-adapter Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a COF-compliant `IFulfillmentAdapter` for Magento 2 / Adobe Commerce, porting logic from `magento2-onx-mcp` v0.1 into the adapter pattern.

**Architecture:** The adapter implements `IFulfillmentAdapter` from `@cof-org/mcp`. A main adapter class delegates to domain services. Services use the MagentoClient for API calls and mappers for data transformation. The COF server handles all MCP protocol concerns.

**Tech Stack:** TypeScript 5.x (strict, ESM), `@cof-org/mcp` v0.5.1+, Node 18+, vitest for tests.

**Source to port from:** `/Users/benmarks/projects/magento2-onx-mcp/src/`

---

### Task 1: Project scaffold — package.json, tsconfig, gitignore

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `eslint.config.js`

**Step 1: Create package.json**

```json
{
  "name": "@benmarks/magento-onx-adapter",
  "version": "0.2.0",
  "description": "Commerce Operations Foundation adapter for Magento 2 / Adobe Commerce",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "exports": {
    ".": {
      "import": "./dist/index.js",
      "types": "./dist/index.d.ts"
    }
  },
  "files": [
    "dist",
    "README.md"
  ],
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint src",
    "prepublishOnly": "npm run build && npm test"
  },
  "keywords": [
    "cof",
    "onx",
    "magento",
    "adobe-commerce",
    "fulfillment",
    "adapter",
    "mcp"
  ],
  "author": "Ben Marks",
  "license": "MIT",
  "dependencies": {
    "@cof-org/mcp": "^0.5.1"
  },
  "devDependencies": {
    "@types/node": "^20.10.5",
    "typescript": "^5.3.3",
    "vitest": "^3.2.4",
    "@eslint/js": "^9.8.0",
    "eslint": "^9.8.0",
    "typescript-eslint": "^8.7.0"
  },
  "engines": {
    "node": ">=18.0.0"
  }
}
```

**Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "lib": ["ES2022"],
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "skipLibCheck": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

**Step 3: Create .gitignore**

```
node_modules/
dist/
.env
*.tgz
```

**Step 4: Create .env.example**

```bash
# COF adapter configuration (passed as ADAPTER_CONFIG JSON in production)
# These are for local development only.

M2_API_URL=https://your-store.example.com
M2_AUTH_METHOD=token
M2_ACCESS_TOKEN=your_integration_access_token

# OAuth 1.0a (alternative to bearer token)
# M2_AUTH_METHOD=oauth
# M2_OAUTH_CONSUMER_KEY=
# M2_OAUTH_CONSUMER_SECRET=
# M2_OAUTH_ACCESS_TOKEN=
# M2_OAUTH_ACCESS_TOKEN_SECRET=

# Optional
M2_STORE_VIEW=default
M2_STORE_CURRENCY=USD
M2_API_VERSION=V1
M2_TIMEOUT=30000
M2_RETRY_ATTEMPTS=3
M2_VENDOR_NAMESPACE=m2
M2_DEBUG_MODE=false
```

**Step 5: Create eslint.config.js**

```js
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: ["dist/", "node_modules/"],
  }
);
```

**Step 6: Install dependencies**

Run: `cd /Users/benmarks/projects/magento-onX-adapter && npm install`
Expected: Clean install, lock file generated

**Step 7: Verify TypeScript compiles (empty project)**

Run: `mkdir -p src && echo 'export {}' > src/index.ts && npx tsc --noEmit`
Expected: No errors

**Step 8: Commit**

```bash
git add package.json package-lock.json tsconfig.json .gitignore .env.example eslint.config.js src/index.ts
git commit -m "feat: scaffold project with package.json, tsconfig, eslint"
```

---

### Task 2: Types — AdapterOptions, ErrorCode, and Magento models

**Files:**
- Create: `src/types.ts`
- Create: `src/models/order.ts`
- Create: `src/models/product.ts`
- Create: `src/models/customer.ts`
- Create: `src/models/inventory.ts`
- Create: `src/models/shipment.ts`
- Create: `src/models/return.ts`
- Create: `src/models/index.ts`
- Create: `src/utils/type-guards.ts`

**Step 1: Create src/types.ts**

Port from `magento2-onx-mcp/src/config.ts` AdapterConfig, adding new fields for retry, debug, and COF compatibility.

```typescript
export interface AdapterOptions {
  apiUrl: string;
  authMethod: "token" | "oauth";
  accessToken?: string;
  oauthConsumerKey?: string;
  oauthConsumerSecret?: string;
  oauthAccessToken?: string;
  oauthAccessTokenSecret?: string;
  storeView: string;
  storeCurrency: string;
  apiVersion: string;
  timeout: number;
  retryAttempts: number;
  vendorNamespace: string;
  debugMode: boolean;
}

export enum ErrorCode {
  CONNECTION_FAILED = "CONNECTION_FAILED",
  AUTHENTICATION_FAILED = "AUTHENTICATION_FAILED",
  NOT_FOUND = "NOT_FOUND",
  INVALID_REQUEST = "INVALID_REQUEST",
  API_ERROR = "API_ERROR",
  TIMEOUT = "TIMEOUT",
}

export const DEFAULTS: Readonly<Omit<AdapterOptions, "apiUrl" | "authMethod">> = {
  storeView: "default",
  storeCurrency: "USD",
  apiVersion: "V1",
  timeout: 30000,
  retryAttempts: 3,
  vendorNamespace: "m2",
  debugMode: false,
};
```

**Step 2: Create model files**

Port all interfaces from `magento2-onx-mcp/src/types/magento.ts`, splitting into domain files. Each model file contains the M2 REST API response interfaces for that domain.

`src/models/order.ts` — M2Address, M2OrderItem, M2Order
`src/models/product.ts` — M2CustomAttribute, M2ConfigurableOption, M2ConfigurableOptionValue, M2CategoryLink, M2MediaGalleryEntry, M2Product
`src/models/customer.ts` — M2Region, M2CustomerAddress, M2Customer
`src/models/inventory.ts` — M2SourceItem, M2StockItem
`src/models/shipment.ts` — M2ShipmentItem, M2ShipmentTrack, M2Shipment
`src/models/return.ts` — M2RmaItem, M2RmaComment, M2RmaTrack, M2Rma, M2CreditMemoItem, M2CreditMemoComment, M2CreditMemo
`src/models/index.ts` — barrel re-export

**Step 3: Create src/utils/type-guards.ts**

```typescript
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
```

**Step 4: Verify compilation**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 5: Commit**

```bash
git add src/types.ts src/models/ src/utils/
git commit -m "feat: add AdapterOptions, ErrorCode, and Magento model types"
```

---

### Task 3: Magento REST client with retry and debug mode

**Files:**
- Create: `src/client/magento-client.ts`
- Create: `tests/client.test.ts`

**Step 1: Write tests for MagentoClient**

```typescript
// tests/client.test.ts
import { describe, it, expect } from "vitest";
import { MagentoClient, MagentoApiError } from "../src/client/magento-client.js";

describe("MagentoClient", () => {
  it("builds search params from criteria", () => {
    // Test the public buildSearchParams method
    const client = new MagentoClient({
      apiUrl: "https://example.com",
      authMethod: "token",
      accessToken: "test",
      storeView: "default",
      apiVersion: "V1",
      timeout: 5000,
      retryAttempts: 0,
      debugMode: false,
    });

    const params = client.buildSearchParams({
      filterGroups: [
        { filters: [{ field: "status", value: "pending", conditionType: "eq" }] },
      ],
      currentPage: 1,
      pageSize: 10,
    });

    expect(params.get("searchCriteria[filterGroups][0][filters][0][field]")).toBe("status");
    expect(params.get("searchCriteria[filterGroups][0][filters][0][value]")).toBe("pending");
    expect(params.get("searchCriteria[currentPage]")).toBe("1");
    expect(params.get("searchCriteria[pageSize]")).toBe("10");
  });

  it("throws MagentoApiError with structured fields", () => {
    const error = new MagentoApiError("test error", 401, "GET", "/orders");
    expect(error.statusCode).toBe(401);
    expect(error.method).toBe("GET");
    expect(error.endpoint).toBe("/orders");
    expect(error.name).toBe("MagentoApiError");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/client.test.ts`
Expected: FAIL (module not found)

**Step 3: Create src/client/magento-client.ts**

Port from `magento2-onx-mcp/src/client/magento-client.ts`. Enhancements:
- Constructor takes a flat options object (not AdapterConfig)
- Add `retryAttempts` and `debugMode` fields
- Add retry logic with exponential backoff in a private `fetchWithRetry` method
- Add `debugLog` helper that writes to stderr when debugMode is true
- Retry on 5xx, 408, 429 status codes; respect `Retry-After` header
- Add `healthCheck()` method that GETs `/store/storeConfigs`

Key implementation details for retry:
```typescript
private async fetchWithRetry(url: string, init: RequestInit, attempt = 1): Promise<Response> {
  try {
    const response = await fetch(url, init);
    if (response.ok || attempt >= this.retryAttempts || !this.isRetryable(response.status)) {
      return response;
    }
    const delay = this.getRetryDelay(response, attempt);
    await this.sleep(delay);
    return this.fetchWithRetry(url, init, attempt + 1);
  } catch (error) {
    if (attempt >= this.retryAttempts) throw error;
    await this.sleep(Math.min(1000 * Math.pow(2, attempt - 1), 10000));
    return this.fetchWithRetry(url, init, attempt + 1);
  }
}

private isRetryable(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

private getRetryDelay(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("Retry-After");
  if (retryAfter) {
    const seconds = parseInt(retryAfter, 10);
    if (!isNaN(seconds)) return seconds * 1000;
  }
  return Math.min(1000 * Math.pow(2, attempt - 1), 10000);
}
```

All existing methods (`get`, `post`, `put`, `buildSearchParams`, `handleError`) are ported as-is, replacing `fetch()` calls with `this.fetchWithRetry()`.

Add a `healthCheck` method:
```typescript
async healthCheck(): Promise<void> {
  await this.get<unknown[]>("store/storeConfigs");
}
```

**Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/client.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/client/ tests/client.test.ts
git commit -m "feat: add MagentoClient with retry and debug mode"
```

---

### Task 4: Mappers — port all existing mappers + add filter-mappers

**Files:**
- Create: `src/mappers/order-mapper.ts`
- Create: `src/mappers/product-mapper.ts`
- Create: `src/mappers/product-variant-mapper.ts`
- Create: `src/mappers/customer-mapper.ts`
- Create: `src/mappers/inventory-mapper.ts`
- Create: `src/mappers/fulfillment-mapper.ts`
- Create: `src/mappers/return-mapper.ts`
- Create: `src/mappers/filter-mappers.ts`
- Create: `tests/mappers.test.ts`

**Step 1: Write mapper tests**

```typescript
// tests/mappers.test.ts
import { describe, it, expect } from "vitest";
import { mapM2OrderToOnx } from "../src/mappers/order-mapper.js";
import { mapM2CustomerToOnx } from "../src/mappers/customer-mapper.js";
import { mapM2ProductToOnx } from "../src/mappers/product-mapper.js";
import { buildSearchCriteria, idsFilter } from "../src/mappers/filter-mappers.js";

describe("order-mapper", () => {
  it("maps M2 order to onX shape", () => {
    const m2Order = {
      entity_id: 1,
      increment_id: "000000001",
      state: "new",
      status: "pending",
      store_id: 1,
      items: [
        { item_id: 1, sku: "TEST-SKU", qty_ordered: 2, price: 10, row_total: 20, product_type: "simple" },
      ],
      customer_email: "test@example.com",
      order_currency_code: "USD",
      subtotal: 20,
      grand_total: 25,
      tax_amount: 5,
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    };

    const result = mapM2OrderToOnx(m2Order, "m2");
    expect(result.id).toBe("1");
    expect(result.name).toBe("000000001");
    expect(result.status).toBe("new");
    expect(result.lineItems).toHaveLength(1);
    expect(result.lineItems[0].sku).toBe("TEST-SKU");
    expect(result.totalPrice).toBe(25);
  });

  it("filters out configurable product items", () => {
    const m2Order = {
      entity_id: 1, increment_id: "1", state: "new", status: "pending", store_id: 1,
      items: [
        { item_id: 1, sku: "CONF", qty_ordered: 1, price: 10, row_total: 10, product_type: "configurable" },
        { item_id: 2, sku: "SIMPLE", qty_ordered: 1, price: 10, row_total: 10, product_type: "simple" },
      ],
      customer_email: "t@t.com", order_currency_code: "USD", subtotal: 10, grand_total: 10, tax_amount: 0,
      created_at: "2026-01-01", updated_at: "2026-01-01",
    };
    const result = mapM2OrderToOnx(m2Order, "m2");
    expect(result.lineItems).toHaveLength(1);
    expect(result.lineItems[0].sku).toBe("SIMPLE");
  });
});

describe("filter-mappers", () => {
  it("builds search criteria with temporal pagination", () => {
    const criteria = buildSearchCriteria({
      createdAtMin: "2026-01-01",
      pageSize: 5,
      skip: 10,
    });
    expect(criteria.pageSize).toBe(5);
    expect(criteria.currentPage).toBe(3); // skip=10, pageSize=5 -> page 3
    expect(criteria.filterGroups).toHaveLength(1);
  });

  it("builds ids filter with comma-separated values", () => {
    const filter = idsFilter("entity_id", ["1", "2", "3"]);
    expect(filter.value).toBe("1,2,3");
    expect(filter.conditionType).toBe("in");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/mappers.test.ts`
Expected: FAIL

**Step 3: Port mappers**

Port the following from `magento2-onx-mcp/src/mappers/`:
- `order-mapper.ts` — copy `mapM2OrderToOnx` and helpers as-is, update imports to use `../models/index.js`
- `product-mapper.ts` — copy `mapM2ProductToOnx` as-is
- `product-variant-mapper.ts` — copy `mapM2ProductVariantToOnx` and `buildDimensions` as-is
- `customer-mapper.ts` — copy `mapM2CustomerToOnx` as-is

Create new files:
- `inventory-mapper.ts` — extract inventory mapping from `get-inventory.ts` tool
- `fulfillment-mapper.ts` — extract `mapShipmentToOnxFulfillment` from `get-fulfillments.ts` tool
- `return-mapper.ts` — extract `mapRmaToOnx`, `mapCreditMemoToOnx`, and `mapRmaToOnxReturn` (from create-return) from the tool files
- `filter-mappers.ts` — extract `buildSearchCriteria`, `idsFilter` from `_helpers.ts`

All mapper files import M2 types from `../models/index.js` instead of `../types/magento.js`.

**Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/mappers.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/mappers/ tests/mappers.test.ts
git commit -m "feat: add mappers for all onX entity types"
```

---

### Task 5: Base service and domain services

**Files:**
- Create: `src/services/base.service.ts`
- Create: `src/services/order.service.ts`
- Create: `src/services/customer.service.ts`
- Create: `src/services/product.service.ts`
- Create: `src/services/inventory.service.ts`
- Create: `src/services/fulfillment.service.ts`
- Create: `src/services/return.service.ts`
- Create: `src/services/index.ts`

**Step 1: Create base.service.ts**

```typescript
import type { FulfillmentToolResult } from "@cof-org/mcp";
import { AdapterError } from "@cof-org/mcp";
import type { MagentoClient } from "../client/magento-client.js";
import { ErrorCode } from "../types.js";
import { getErrorMessage } from "../utils/type-guards.js";

export abstract class BaseService {
  constructor(
    protected client: MagentoClient,
    protected vendorNamespace: string,
    protected storeCurrency: string,
  ) {}

  protected success<T>(payload: T): FulfillmentToolResult<T> {
    return { success: true, ...payload } as FulfillmentToolResult<T>;
  }

  protected failure<T>(message: string, error?: unknown): FulfillmentToolResult<T> {
    return {
      success: false,
      error: error ?? new AdapterError(message, ErrorCode.API_ERROR, { message }),
      message,
    } as FulfillmentToolResult<T>;
  }

  protected wrapError(operation: string, error: unknown): string {
    return `${operation} failed: ${getErrorMessage(error)}`;
  }
}
```

**Step 2: Create order.service.ts**

Port logic from `create-sales-order.ts`, `update-order.ts`, `cancel-order.ts`, and `get-orders.ts` tool files. Each tool's callback becomes a method on OrderService.

```typescript
import type {
  CreateSalesOrderInput, CancelOrderInput, UpdateOrderInput,
  GetOrdersInput, OrderResult, FulfillmentToolResult, Order,
} from "@cof-org/mcp";
import type { MagentoListResponse } from "../client/magento-client.js";
import type { M2Order } from "../models/index.js";
import { mapM2OrderToOnx } from "../mappers/order-mapper.js";
import { buildSearchCriteria, idsFilter } from "../mappers/filter-mappers.js";
import { BaseService } from "./base.service.js";

export class OrderService extends BaseService {
  async createSalesOrder(input: CreateSalesOrderInput): Promise<OrderResult> {
    // Port logic from create-sales-order.ts callback
    // Use this.client instead of client parameter
    // Return this.success({ order }) or this.failure(msg)
  }

  async cancelOrder(input: CancelOrderInput): Promise<OrderResult> {
    // Port logic from cancel-order.ts callback
  }

  async updateOrder(input: UpdateOrderInput): Promise<OrderResult> {
    // Port logic from update-order.ts callback
  }

  async getOrders(input: GetOrdersInput): Promise<FulfillmentToolResult<{ orders: Order[] }>> {
    // Port logic from get-orders.ts callback
  }
}
```

Key changes from tool files:
- Input types come from `@cof-org/mcp` (COF's typed inputs), not from zod schemas
- Return `this.success()` / `this.failure()` instead of `successResult()` / `errorResult()`
- Access `input.order` properties via COF types (may differ slightly from zod schemas — check the actual COF input types and adjust property access accordingly)
- `vendorNamespace` and `storeCurrency` come from `this.vendorNamespace` / `this.storeCurrency`

**Step 3: Create customer.service.ts**

Port logic from `get-customers.ts`.

**Step 4: Create product.service.ts**

Port logic from `get-products.ts` and `get-product-variants.ts`. Both become methods on ProductService.

**Step 5: Create inventory.service.ts**

Port logic from `get-inventory.ts` including MSI + legacy fallback.

**Step 6: Create fulfillment.service.ts**

Port logic from `fulfill-order.ts` and `get-fulfillments.ts`.

**Step 7: Create return.service.ts**

Port logic from `create-return.ts` and `get-returns.ts` including RMA + credit memo fallback.

**Step 8: Create services/index.ts barrel**

```typescript
export { OrderService } from "./order.service.js";
export { CustomerService } from "./customer.service.js";
export { ProductService } from "./product.service.js";
export { InventoryService } from "./inventory.service.js";
export { FulfillmentService } from "./fulfillment.service.js";
export { ReturnService } from "./return.service.js";
```

**Step 9: Verify compilation**

Run: `npx tsc --noEmit`
Expected: No errors. If COF types differ from what we expect, adjust service method signatures.

**Step 10: Commit**

```bash
git add src/services/
git commit -m "feat: add domain services for all onX operations"
```

---

### Task 6: Main adapter class and index.ts exports

**Files:**
- Create: `src/adapter.ts`
- Modify: `src/index.ts`

**Step 1: Write adapter test**

```typescript
// tests/adapter.test.ts
import { describe, it, expect } from "vitest";
import { MagentoFulfillmentAdapter } from "../src/adapter.js";

describe("MagentoFulfillmentAdapter", () => {
  it("throws if apiUrl is missing", () => {
    expect(() => new MagentoFulfillmentAdapter({})).toThrow("apiUrl is required");
  });

  it("throws if no auth credentials provided for token method", () => {
    expect(() => new MagentoFulfillmentAdapter({
      options: { apiUrl: "https://example.com", authMethod: "token" },
    })).toThrow("accessToken is required");
  });

  it("constructs with valid token config", () => {
    const adapter = new MagentoFulfillmentAdapter({
      options: {
        apiUrl: "https://example.com",
        authMethod: "token",
        accessToken: "test-token",
      },
    });
    expect(adapter).toBeDefined();
  });

  it("reports unhealthy when not connected", async () => {
    const adapter = new MagentoFulfillmentAdapter({
      options: {
        apiUrl: "https://example.com",
        accessToken: "test-token",
      },
    });
    const health = await adapter.healthCheck();
    expect(health.status).toBe("unhealthy");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run tests/adapter.test.ts`
Expected: FAIL

**Step 3: Create src/adapter.ts**

Follow the VirtoCommerce adapter pattern:

```typescript
import type {
  IFulfillmentAdapter, AdapterConfig, AdapterCapabilities, HealthStatus,
  OrderResult, ReturnResult, FulfillmentToolResult,
  Order, Fulfillment, Return, InventoryItem, Product, ProductVariant, Customer,
  CreateSalesOrderInput, CreateReturnInput, CancelOrderInput, UpdateOrderInput,
  FulfillOrderInput, GetOrdersInput, GetInventoryInput, GetProductsInput,
  GetProductVariantsInput, GetCustomersInput, GetFulfillmentsInput, GetReturnsInput,
} from "@cof-org/mcp";
import { AdapterError } from "@cof-org/mcp";
import { MagentoClient } from "./client/magento-client.js";
import type { AdapterOptions } from "./types.js";
import { ErrorCode, DEFAULTS } from "./types.js";
import { getErrorMessage } from "./utils/type-guards.js";
import {
  OrderService, CustomerService, ProductService,
  InventoryService, FulfillmentService, ReturnService,
} from "./services/index.js";

export class MagentoFulfillmentAdapter implements IFulfillmentAdapter {
  private client: MagentoClient;
  private connected = false;
  private options: AdapterOptions;

  // Domain services
  private orderService: OrderService;
  private customerService: CustomerService;
  private productService: ProductService;
  private inventoryService: InventoryService;
  private fulfillmentService: FulfillmentService;
  private returnService: ReturnService;

  constructor(config: Partial<AdapterOptions> & { options?: Partial<AdapterOptions> } = {}) {
    const opts = config.options || config;

    if (!opts.apiUrl) {
      throw new AdapterError("apiUrl is required", ErrorCode.INVALID_REQUEST);
    }

    const authMethod = opts.authMethod || "token";
    if (authMethod === "token" && !opts.accessToken) {
      throw new AdapterError("accessToken is required when authMethod is token", ErrorCode.INVALID_REQUEST);
    }
    if (authMethod === "oauth" && (!opts.oauthConsumerKey || !opts.oauthConsumerSecret || !opts.oauthAccessToken || !opts.oauthAccessTokenSecret)) {
      throw new AdapterError("All OAuth credentials are required when authMethod is oauth", ErrorCode.INVALID_REQUEST);
    }

    this.options = {
      apiUrl: opts.apiUrl,
      authMethod,
      accessToken: opts.accessToken,
      oauthConsumerKey: opts.oauthConsumerKey,
      oauthConsumerSecret: opts.oauthConsumerSecret,
      oauthAccessToken: opts.oauthAccessToken,
      oauthAccessTokenSecret: opts.oauthAccessTokenSecret,
      storeView: opts.storeView || DEFAULTS.storeView,
      storeCurrency: opts.storeCurrency || DEFAULTS.storeCurrency,
      apiVersion: opts.apiVersion || DEFAULTS.apiVersion,
      timeout: opts.timeout || DEFAULTS.timeout,
      retryAttempts: opts.retryAttempts ?? DEFAULTS.retryAttempts,
      vendorNamespace: opts.vendorNamespace || DEFAULTS.vendorNamespace,
      debugMode: opts.debugMode || DEFAULTS.debugMode,
    };

    this.client = new MagentoClient(this.options);

    const ns = this.options.vendorNamespace;
    const currency = this.options.storeCurrency;

    this.orderService = new OrderService(this.client, ns, currency);
    this.customerService = new CustomerService(this.client, ns, currency);
    this.productService = new ProductService(this.client, ns, currency);
    this.inventoryService = new InventoryService(this.client, ns, currency);
    this.fulfillmentService = new FulfillmentService(this.client, ns, currency);
    this.returnService = new ReturnService(this.client, ns, currency);
  }

  async initialize(config: AdapterConfig): Promise<void> {
    if (config.options) {
      // Merge any runtime options from COF server
    }
  }

  async connect(): Promise<void> {
    try {
      await this.client.healthCheck();
      this.connected = true;
      console.error(`magento-onX-adapter connected to ${this.options.apiUrl}`);
    } catch (error) {
      this.connected = false;
      throw new AdapterError(
        `Connection failed: ${getErrorMessage(error)}`,
        ErrorCode.CONNECTION_FAILED,
        error,
      );
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false;
  }

  async healthCheck(): Promise<HealthStatus> {
    try {
      await this.client.healthCheck();
      return {
        status: "healthy",
        timestamp: new Date().toISOString(),
        checks: [
          { name: "api_connection", status: "pass", message: "Magento API is reachable" },
          { name: "authentication", status: this.connected ? "pass" : "warn", message: this.connected ? "Authenticated" : "Not connected" },
        ],
        version: "0.2.0",
      };
    } catch (error) {
      return {
        status: "unhealthy",
        timestamp: new Date().toISOString(),
        checks: [
          { name: "api_connection", status: "fail", message: `Health check failed: ${getErrorMessage(error)}` },
        ],
      };
    }
  }

  async getCapabilities(): Promise<AdapterCapabilities> {
    return {
      supportsOrderCapture: true,
      supportsShipping: true,
      supportsCustomFields: true,
      maxBatchSize: 50,
    };
  }

  // --- Action operations ---
  async createSalesOrder(input: CreateSalesOrderInput): Promise<OrderResult> {
    return this.orderService.createSalesOrder(input);
  }

  async cancelOrder(input: CancelOrderInput): Promise<OrderResult> {
    return this.orderService.cancelOrder(input);
  }

  async updateOrder(input: UpdateOrderInput): Promise<OrderResult> {
    return this.orderService.updateOrder(input);
  }

  async fulfillOrder(input: FulfillOrderInput): Promise<FulfillmentToolResult<{ fulfillment: Fulfillment }>> {
    return this.fulfillmentService.fulfillOrder(input);
  }

  async createReturn(input: CreateReturnInput): Promise<ReturnResult> {
    return this.returnService.createReturn(input);
  }

  // --- Query operations ---
  async getOrders(input: GetOrdersInput): Promise<FulfillmentToolResult<{ orders: Order[] }>> {
    return this.orderService.getOrders(input);
  }

  async getInventory(input: GetInventoryInput): Promise<FulfillmentToolResult<{ inventory: InventoryItem[] }>> {
    return this.inventoryService.getInventory(input);
  }

  async getProducts(input: GetProductsInput): Promise<FulfillmentToolResult<{ products: Product[] }>> {
    return this.productService.getProducts(input);
  }

  async getProductVariants(input: GetProductVariantsInput): Promise<FulfillmentToolResult<{ productVariants: ProductVariant[] }>> {
    return this.productService.getProductVariants(input);
  }

  async getCustomers(input: GetCustomersInput): Promise<FulfillmentToolResult<{ customers: Customer[] }>> {
    return this.customerService.getCustomers(input);
  }

  async getFulfillments(input: GetFulfillmentsInput): Promise<FulfillmentToolResult<{ fulfillments: Fulfillment[] }>> {
    return this.fulfillmentService.getFulfillments(input);
  }

  async getReturns(input: GetReturnsInput): Promise<FulfillmentToolResult<{ returns: Return[] }>> {
    return this.returnService.getReturns(input);
  }
}
```

**Step 4: Update src/index.ts**

```typescript
import { MagentoFulfillmentAdapter } from "./adapter.js";
export default MagentoFulfillmentAdapter;
export { MagentoFulfillmentAdapter } from "./adapter.js";
```

**Step 5: Run tests**

Run: `npx vitest run tests/adapter.test.ts`
Expected: PASS

**Step 6: Verify full compilation**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 7: Commit**

```bash
git add src/adapter.ts src/index.ts tests/adapter.test.ts
git commit -m "feat: add MagentoFulfillmentAdapter implementing IFulfillmentAdapter"
```

---

### Task 7: Documentation — README, LIMITATIONS.md, CLAUDE.md

**Files:**
- Create: `README.md`
- Create: `LIMITATIONS.md`
- Create: `CLAUDE.md`

**Step 1: Create README.md**

Include:
- Project overview (COF adapter for Magento 2 / Adobe Commerce)
- Quick start (npm install, ADAPTER_CONFIG, Claude Desktop config)
- Supported operations table (5 actions + 7 queries)
- Configuration reference (all AdapterOptions fields)
- Platform compatibility (M2 OS, AC, ACCS, Mage-OS)
- Auth methods (token + OAuth 1.0a)
- Development setup (build, test, lint)

**Step 2: Create LIMITATIONS.md**

Document:
- Admin API pricing bypass: `create-sales-order` requires explicit `unitPrice` on every line item
- Order updates: M2 has limited order mutation support (hold/unhold, comments, billing address)
- Returns: Adobe Commerce uses RMA API; Open Source falls back to credit memos with reduced capabilities
- Inventory: MSI primary, legacy catalogInventory fallback — no inventory reservation API
- Fulfillments: M2 shipments are always status "shipped" (no granular tracking status)
- Pagination: M2 uses page-based pagination; non-aligned `skip` values are rounded to page boundaries
- Configurable products: Variant lookups require per-parent API calls (N+1 pattern)

**Step 3: Create CLAUDE.md**

```markdown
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
```

**Step 4: Commit**

```bash
git add README.md LIMITATIONS.md CLAUDE.md
git commit -m "docs: add README, LIMITATIONS, and CLAUDE.md"
```

---

### Task 8: Build, test, and final verification

**Files:**
- No new files

**Step 1: Full build**

Run: `npm run build`
Expected: Clean compilation to dist/

**Step 2: Run all tests**

Run: `npm test`
Expected: All tests pass

**Step 3: Run lint**

Run: `npm run lint`
Expected: No errors

**Step 4: Verify dist/ exports**

Run: `node -e "import('./dist/index.js').then(m => console.log(typeof m.default, typeof m.MagentoFulfillmentAdapter))"`
Expected: `function function`

**Step 5: Commit any fixes**

```bash
git add -A
git commit -m "fix: resolve any build/lint issues"
```

---

### Task 9: Create GitHub repository and push

**Step 1: Create the GitHub repo**

Run: `gh repo create benmarks/magento-onX-adapter --public --description "Commerce Operations Foundation adapter for Magento 2 / Adobe Commerce" --source /Users/benmarks/projects/magento-onX-adapter --push`

**Step 2: Verify repo exists**

Run: `gh repo view benmarks/magento-onX-adapter`
Expected: Repo details displayed
