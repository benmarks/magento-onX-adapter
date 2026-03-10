import { describe, it, expect } from "vitest";
import { MagentoFulfillmentAdapter } from "../src/adapter.js";

describe("MagentoFulfillmentAdapter", () => {
  it("throws if apiUrl is missing", () => {
    expect(() => new MagentoFulfillmentAdapter({})).toThrow("apiUrl is required");
  });

  it("throws if no auth credentials for token method", () => {
    expect(() => new MagentoFulfillmentAdapter({
      options: { apiUrl: "https://example.com", authMethod: "token" },
    })).toThrow("accessToken is required");
  });

  it("throws if incomplete OAuth credentials", () => {
    expect(() => new MagentoFulfillmentAdapter({
      options: { apiUrl: "https://example.com", authMethod: "oauth", oauthConsumerKey: "key" },
    })).toThrow("All OAuth credentials are required");
  });

  it("constructs with valid token config", () => {
    const adapter = new MagentoFulfillmentAdapter({
      options: { apiUrl: "https://example.com", authMethod: "token", accessToken: "test-token" },
    });
    expect(adapter).toBeDefined();
  });

  it("constructs with flat config (no options wrapper)", () => {
    const adapter = new MagentoFulfillmentAdapter({
      apiUrl: "https://example.com", accessToken: "test-token",
    });
    expect(adapter).toBeDefined();
  });

  it("reports unhealthy when not connected", async () => {
    const adapter = new MagentoFulfillmentAdapter({
      options: { apiUrl: "https://example.com", accessToken: "test-token" },
    });
    const health = await adapter.healthCheck();
    expect(health.status).toBe("unhealthy");
  });

  it("disconnects cleanly", async () => {
    const adapter = new MagentoFulfillmentAdapter({
      options: { apiUrl: "https://example.com", accessToken: "test-token" },
    });
    await expect(adapter.disconnect()).resolves.not.toThrow();
  });

  it("returns capabilities", async () => {
    const adapter = new MagentoFulfillmentAdapter({
      options: { apiUrl: "https://example.com", accessToken: "test-token" },
    });
    const caps = await adapter.getCapabilities();
    expect(caps.supportsOrderCapture).toBe(true);
    expect(caps.supportsShipping).toBe(true);
    expect(caps.supportsCustomFields).toBe(true);
  });
});
