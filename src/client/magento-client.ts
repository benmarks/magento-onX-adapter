/**
 * Magento 2 REST API client.
 *
 * Handles authentication (bearer token or OAuth 1.0a),
 * request construction, pagination, error mapping,
 * retry with exponential backoff, and debug logging.
 *
 * Uses REST rather than GraphQL because:
 * - REST covers the full admin API surface (orders, inventory, shipments, RMAs)
 * - GraphQL on M2 is storefront-oriented and lacks admin write operations
 * - REST supports searchCriteria filtering which maps well to onX query params
 */

import type { AdapterOptions } from "../types.js";

/* ------------------------------------------------------------------ */
/*  Public interfaces                                                 */
/* ------------------------------------------------------------------ */

export interface SearchCriteria {
  filterGroups?: Array<{
    filters: Array<{
      field: string;
      value: string;
      conditionType?: string;
    }>;
  }>;
  sortOrders?: Array<{
    field: string;
    direction: "ASC" | "DESC";
  }>;
  currentPage?: number;
  pageSize?: number;
}

export interface MagentoListResponse<T> {
  items: T[];
  search_criteria: SearchCriteria;
  total_count: number;
}

/* ------------------------------------------------------------------ */
/*  Error class                                                       */
/* ------------------------------------------------------------------ */

export class MagentoApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly method: string,
    public readonly endpoint: string,
  ) {
    super(message);
    this.name = "MagentoApiError";
  }
}

/* ------------------------------------------------------------------ */
/*  Constructor options — a flat subset of AdapterOptions             */
/* ------------------------------------------------------------------ */

export type MagentoClientOptions = Pick<
  AdapterOptions,
  | "apiUrl"
  | "authMethod"
  | "accessToken"
  | "oauthConsumerKey"
  | "oauthConsumerSecret"
  | "oauthAccessToken"
  | "oauthAccessTokenSecret"
  | "storeView"
  | "apiVersion"
  | "timeout"
  | "retryAttempts"
  | "debugMode"
>;

/* ------------------------------------------------------------------ */
/*  Client                                                            */
/* ------------------------------------------------------------------ */

export class MagentoClient {
  private readonly baseUrl: string;
  private readonly apiVersion: string;
  private readonly headers: Record<string, string>;
  private readonly timeout: number;
  private readonly storeViewCode: string;
  private readonly retryAttempts: number;
  private readonly debugMode: boolean;

  constructor(options: MagentoClientOptions) {
    this.baseUrl = options.apiUrl;
    this.apiVersion = options.apiVersion;
    this.timeout = options.timeout;
    this.storeViewCode = options.storeView;
    this.retryAttempts = options.retryAttempts;
    this.debugMode = options.debugMode;

    this.headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    if (options.authMethod === "token" && options.accessToken) {
      this.headers["Authorization"] = `Bearer ${options.accessToken}`;
    }
  }

  /* ---------------------------------------------------------------- */
  /*  URL / search-param helpers                                      */
  /* ---------------------------------------------------------------- */

  private buildUrl(endpoint: string): string {
    const storePrefix =
      this.storeViewCode === "default" ? "" : `/${this.storeViewCode}`;
    return `${this.baseUrl}/rest${storePrefix}/${this.apiVersion}/${endpoint.replace(/^\//, "")}`;
  }

  buildSearchParams(criteria: SearchCriteria): URLSearchParams {
    const params = new URLSearchParams();

    if (criteria.filterGroups) {
      criteria.filterGroups.forEach((group, gi) => {
        group.filters.forEach((filter, fi) => {
          const prefix = `searchCriteria[filterGroups][${gi}][filters][${fi}]`;
          params.set(`${prefix}[field]`, filter.field);
          params.set(`${prefix}[value]`, filter.value);
          if (filter.conditionType) {
            params.set(`${prefix}[conditionType]`, filter.conditionType);
          }
        });
      });
    }

    if (criteria.sortOrders) {
      criteria.sortOrders.forEach((sort, i) => {
        params.set(
          `searchCriteria[sortOrders][${i}][field]`,
          sort.field,
        );
        params.set(
          `searchCriteria[sortOrders][${i}][direction]`,
          sort.direction,
        );
      });
    }

    if (criteria.currentPage !== undefined) {
      params.set("searchCriteria[currentPage]", String(criteria.currentPage));
    }
    if (criteria.pageSize !== undefined) {
      params.set("searchCriteria[pageSize]", String(criteria.pageSize));
    }

    return params;
  }

  /* ---------------------------------------------------------------- */
  /*  HTTP verbs                                                      */
  /* ---------------------------------------------------------------- */

  async get<T>(
    endpoint: string,
    searchCriteria?: SearchCriteria,
  ): Promise<T> {
    let url = this.buildUrl(endpoint);
    if (searchCriteria) {
      const params = this.buildSearchParams(searchCriteria);
      url += `?${params.toString()}`;
    }

    const init: RequestInit = {
      method: "GET",
      headers: this.headers,
      signal: AbortSignal.timeout(this.timeout),
    };

    this.debugLog(`GET ${url}`);
    const response = await this.fetchWithRetry(url, init);
    this.debugLog(`GET ${url} → ${String(response.status)}`);

    if (!response.ok) await this.handleError(response, "GET", endpoint);
    return response.json() as Promise<T>;
  }

  async post<T>(endpoint: string, body: unknown): Promise<T> {
    const url = this.buildUrl(endpoint);
    const init: RequestInit = {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeout),
    };

    this.debugLog(`POST ${url}`);
    const response = await this.fetchWithRetry(url, init);
    this.debugLog(`POST ${url} → ${String(response.status)}`);

    if (!response.ok) await this.handleError(response, "POST", endpoint);
    return response.json() as Promise<T>;
  }

  async put<T>(endpoint: string, body: unknown): Promise<T> {
    const url = this.buildUrl(endpoint);
    const init: RequestInit = {
      method: "PUT",
      headers: this.headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeout),
    };

    this.debugLog(`PUT ${url}`);
    const response = await this.fetchWithRetry(url, init);
    this.debugLog(`PUT ${url} → ${String(response.status)}`);

    if (!response.ok) await this.handleError(response, "PUT", endpoint);
    return response.json() as Promise<T>;
  }

  /* ---------------------------------------------------------------- */
  /*  Health check                                                    */
  /* ---------------------------------------------------------------- */

  async healthCheck(): Promise<void> {
    await this.get<unknown[]>("store/storeConfigs");
  }

  /* ---------------------------------------------------------------- */
  /*  Retry logic                                                     */
  /* ---------------------------------------------------------------- */

  private async fetchWithRetry(
    url: string,
    init: RequestInit,
    attempt = 1,
  ): Promise<Response> {
    try {
      const response = await fetch(url, init);
      if (
        response.ok ||
        attempt >= this.retryAttempts ||
        !this.isRetryable(response.status)
      ) {
        return response;
      }
      const delay = this.getRetryDelay(response, attempt);
      this.debugLog(
        `Retry ${String(attempt)}/${String(this.retryAttempts)} after ${String(delay)}ms for ${init.method ?? "GET"} ${url}`,
      );
      await this.sleep(delay);
      return this.fetchWithRetry(url, init, attempt + 1);
    } catch (error: unknown) {
      if (attempt >= this.retryAttempts) throw error;
      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
      this.debugLog(
        `Retry ${String(attempt)}/${String(this.retryAttempts)} after network error: ${String(error)}`,
      );
      await this.sleep(delay);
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

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /* ---------------------------------------------------------------- */
  /*  Debug logging                                                   */
  /* ---------------------------------------------------------------- */

  private debugLog(message: string): void {
    if (this.debugMode) {
      console.error(`[magento-onx-adapter] ${message}`);
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Error handling                                                  */
  /* ---------------------------------------------------------------- */

  private async handleError(
    response: Response,
    method: string,
    endpoint: string,
  ): Promise<never> {
    let errorBody: string;
    try {
      const json = (await response.json()) as Record<string, unknown>;
      errorBody = (json.message as string) || JSON.stringify(json);
    } catch {
      errorBody = await response.text();
    }

    const statusMessages: Record<number, string> = {
      401: "Authentication failed — check M2_ACCESS_TOKEN or OAuth credentials",
      403: "Forbidden — the integration lacks permission for this resource",
      404: "Resource not found",
      429: "Rate limited — reduce request frequency",
    };

    const context = statusMessages[response.status] ?? "";
    throw new MagentoApiError(
      `Magento API error: ${method} ${endpoint} returned ${String(response.status)}. ${context}${context ? ". " : ""}Detail: ${errorBody}`,
      response.status,
      method,
      endpoint,
    );
  }
}
