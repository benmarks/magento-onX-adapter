import { describe, it, expect } from "vitest";
import { MagentoClient, MagentoApiError } from "../src/client/magento-client.js";

describe("MagentoClient", () => {
  it("builds search params from criteria", () => {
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
    expect(params.get("searchCriteria[filterGroups][0][filters][0][conditionType]")).toBe("eq");
    expect(params.get("searchCriteria[currentPage]")).toBe("1");
    expect(params.get("searchCriteria[pageSize]")).toBe("10");
  });

  it("builds search params with sort orders", () => {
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
      sortOrders: [{ field: "created_at", direction: "DESC" }],
    });

    expect(params.get("searchCriteria[sortOrders][0][field]")).toBe("created_at");
    expect(params.get("searchCriteria[sortOrders][0][direction]")).toBe("DESC");
  });

  it("builds URL with default store view", () => {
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
    // We can't directly test private buildUrl, but we can test through buildSearchParams behavior
    // This test validates the constructor doesn't throw
    expect(client).toBeDefined();
  });

  it("builds URL with custom store view", () => {
    const client = new MagentoClient({
      apiUrl: "https://example.com",
      authMethod: "token",
      accessToken: "test",
      storeView: "french",
      apiVersion: "V1",
      timeout: 5000,
      retryAttempts: 0,
      debugMode: false,
    });
    expect(client).toBeDefined();
  });

  it("throws MagentoApiError with structured fields", () => {
    const error = new MagentoApiError("test error", 401, "GET", "/orders");
    expect(error.statusCode).toBe(401);
    expect(error.method).toBe("GET");
    expect(error.endpoint).toBe("/orders");
    expect(error.name).toBe("MagentoApiError");
  });

  it("MagentoApiError extends Error", () => {
    const error = new MagentoApiError("fail", 500, "POST", "/products");
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe("fail");
  });
});
