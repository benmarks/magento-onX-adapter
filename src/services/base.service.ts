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
