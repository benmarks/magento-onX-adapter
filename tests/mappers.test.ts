import { describe, it, expect } from "vitest";
import { mapM2OrderToOnx } from "../src/mappers/order-mapper.js";
import { mapM2CustomerToOnx } from "../src/mappers/customer-mapper.js";
import { mapM2ProductToOnx } from "../src/mappers/product-mapper.js";
import { buildSearchCriteria, idsFilter } from "../src/mappers/filter-mappers.js";
import { mapMsiItemToOnx } from "../src/mappers/inventory-mapper.js";
import { mapShipmentToOnxFulfillment } from "../src/mappers/fulfillment-mapper.js";

describe("order-mapper", () => {
  it("maps M2 order to onX shape", () => {
    const m2Order = {
      entity_id: 1, increment_id: "000000001", state: "new", status: "pending", store_id: 1,
      items: [{ item_id: 1, sku: "TEST-SKU", qty_ordered: 2, price: 10, row_total: 20, product_type: "simple" }],
      customer_email: "test@example.com", order_currency_code: "USD",
      subtotal: 20, grand_total: 25, tax_amount: 5,
      created_at: "2026-01-01", updated_at: "2026-01-01",
    };
    const result = mapM2OrderToOnx(m2Order, "m2");
    expect(result.id).toBe("1");
    expect(result.name).toBe("000000001");
    expect(result.status).toBe("new");
    expect(result.lineItems).toHaveLength(1);
    expect((result.lineItems as Array<{ sku: string }>)[0].sku).toBe("TEST-SKU");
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
    expect((result.lineItems as Array<{ sku: string }>)[0].sku).toBe("SIMPLE");
  });
});

describe("customer-mapper", () => {
  it("maps M2 customer to onX shape", () => {
    const customer = {
      id: 42, email: "jane@example.com", firstname: "Jane", lastname: "Doe",
      created_at: "2026-01-01", updated_at: "2026-01-01", group_id: 1,
    };
    const result = mapM2CustomerToOnx(customer, "m2");
    expect(result.id).toBe("42");
    expect(result.email).toBe("jane@example.com");
    expect(result.firstName).toBe("Jane");
  });
});

describe("product-mapper", () => {
  it("maps M2 product to onX shape", () => {
    const product = {
      id: 10, sku: "SKU-1", name: "Widget", status: 1, price: 19.99, type_id: "simple",
      attribute_set_id: 4, created_at: "2026-01-01", updated_at: "2026-01-01",
    };
    const result = mapM2ProductToOnx(product, "m2", "USD");
    expect(result.id).toBe("10");
    expect(result.name).toBe("Widget");
    expect(result.status).toBe("active");
  });
});

describe("inventory-mapper", () => {
  it("maps MSI source item to onX inventory", () => {
    const result = mapMsiItemToOnx({ sku: "SKU-1", source_code: "warehouse_1", quantity: 50 }, "m2");
    expect(result.sku).toBe("SKU-1");
    expect(result.locationId).toBe("warehouse_1");
    expect(result.available).toBe(50);
  });
});

describe("fulfillment-mapper", () => {
  it("maps M2 shipment to onX fulfillment", () => {
    const shipment = {
      entity_id: 5, order_id: 1, created_at: "2026-01-01", updated_at: "2026-01-01",
      items: [{ sku: "SKU-1", qty: 2, name: "Widget" }],
      tracks: [{ track_number: "1Z999", carrier_code: "ups", title: "UPS" }],
    };
    const result = mapShipmentToOnxFulfillment(shipment, "m2");
    expect(result.id).toBe("5");
    expect(result.orderId).toBe("1");
    expect(result.trackingNumbers).toContain("1Z999");
  });
});

describe("filter-mappers", () => {
  it("builds search criteria with temporal pagination", () => {
    const criteria = buildSearchCriteria({ createdAtMin: "2026-01-01", pageSize: 5, skip: 10 });
    expect(criteria.pageSize).toBe(5);
    expect(criteria.currentPage).toBe(3);
    expect(criteria.filterGroups).toHaveLength(1);
  });

  it("builds ids filter", () => {
    const filter = idsFilter("entity_id", ["1", "2", "3"]);
    expect(filter.value).toBe("1,2,3");
    expect(filter.conditionType).toBe("in");
  });
});
