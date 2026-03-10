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

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async initialize(_config: AdapterConfig): Promise<void> {
    // COF server may pass runtime config — no-op for now
  }

  async connect(): Promise<void> {
    try {
      await this.client.healthCheck();
      this.connected = true;
      console.error(`magento-onX-adapter connected to ${this.options.apiUrl}`);
    } catch (error) {
      this.connected = false;
      throw new AdapterError(`Connection failed: ${getErrorMessage(error)}`, ErrorCode.CONNECTION_FAILED, error);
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

  // Action operations — delegate to services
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

  // Query operations — delegate to services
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
