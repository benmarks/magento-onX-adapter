/**
 * Order service: handles create, update, cancel, and get operations for orders.
 *
 * Ports logic from the original tool files:
 * - create-sales-order.ts
 * - update-order.ts
 * - cancel-order.ts
 * - get-orders.ts
 */

import type {
  FulfillmentToolResult,
  OrderResult,
  Order,
  CreateSalesOrderInput,
  CancelOrderInput,
  UpdateOrderInput,
  GetOrdersInput,
} from "@cof-org/mcp";
import type { M2Order } from "../models/index.js";
import type { MagentoListResponse } from "../client/magento-client.js";
import { mapM2OrderToOnx } from "../mappers/order-mapper.js";
import { buildSearchCriteria, idsFilter } from "../mappers/filter-mappers.js";
import { BaseService } from "./base.service.js";

interface OnxAddress {
  firstName?: string;
  lastName?: string;
  company?: string;
  address1?: string;
  address2?: string;
  city?: string;
  stateOrProvince?: string;
  zipCodeOrPostalCode?: string;
  country?: string;
  phone?: string;
  email?: string;
}

export class OrderService extends BaseService {

  async createSalesOrder(input: CreateSalesOrderInput): Promise<OrderResult> {
    try {
      const order = input.order;
      const email = order.customer?.email || order.billingAddress?.email || "guest@example.com";

      // Build M2 order items
      const m2Items = order.lineItems.map((item) => ({
        sku: item.sku,
        name: item.name || item.sku,
        qty_ordered: item.quantity,
        price: item.unitPrice || 0,
        base_price: item.unitPrice || 0,
        row_total: item.totalPrice ?? (item.unitPrice || 0) * item.quantity,
        base_row_total: item.totalPrice ?? (item.unitPrice || 0) * item.quantity,
        product_type: "simple",
      }));

      const subtotal = order.subTotalPrice ?? m2Items.reduce((sum, i) => sum + i.row_total, 0);
      const shippingAmount = order.shippingPrice || 0;
      const discount = order.orderDiscount || 0;
      const tax = order.orderTax || 0;
      const grandTotal = order.totalPrice ?? (subtotal + shippingAmount + tax - discount);

      const billingAddr = this.mapOnxAddressToM2(order.billingAddress || {}, email);
      const shippingAddr = this.mapOnxAddressToM2(order.shippingAddress || order.billingAddress || {}, email);

      const carrierCode = order.shippingCode || order.shippingCarrier || "flatrate";
      const methodCode = order.shippingClass || "flatrate";
      const shippingMethod = `${carrierCode}_${methodCode}`;

      const entity: Record<string, unknown> = {
        customer_email: email,
        customer_firstname: order.customer?.firstName || billingAddr.firstname,
        customer_lastname: order.customer?.lastName || billingAddr.lastname,
        base_currency_code: order.currency || this.storeCurrency,
        global_currency_code: order.currency || this.storeCurrency,
        order_currency_code: order.currency || this.storeCurrency,
        store_currency_code: order.currency || this.storeCurrency,
        store_id: 1,
        state: order.status || "new",
        status: order.status || "pending",
        is_virtual: 0,
        subtotal,
        base_subtotal: subtotal,
        grand_total: grandTotal,
        base_grand_total: grandTotal,
        shipping_amount: shippingAmount,
        base_shipping_amount: shippingAmount,
        tax_amount: tax,
        base_tax_amount: tax,
        discount_amount: discount > 0 ? -discount : 0,
        base_discount_amount: discount > 0 ? -discount : 0,
        shipping_description: order.shippingCarrier || "Flat Rate - Fixed",
        shipping_method: shippingMethod,
        items: m2Items,
        billing_address: billingAddr,
        payment: { method: "checkmo" },
        extension_attributes: {
          shipping_assignments: [
            {
              shipping: {
                address: shippingAddr,
                method: shippingMethod,
              },
              items: m2Items,
            },
          ],
        },
      };

      if (order.externalId) {
        entity.ext_order_id = order.externalId;
      }

      // Single POST creates the order and returns the full entity
      const m2Order = await this.client.post<M2Order>("orders", { entity });

      // Add order note as comment if provided
      if (order.orderNote) {
        await this.client.post(`orders/${String(m2Order.entity_id)}/comments`, {
          statusHistory: {
            comment: order.orderNote,
            is_customer_notified: 0,
            is_visible_on_front: 0,
          },
        });
      }

      return this.success({ order: mapM2OrderToOnx(m2Order, this.vendorNamespace) as Order });
    } catch (error: unknown) {
      return this.failure(this.wrapError("createSalesOrder", error));
    }
  }

  async cancelOrder(input: CancelOrderInput): Promise<OrderResult> {
    try {
      const success = await this.client.post<boolean>(`orders/${input.orderId}/cancel`, {});

      if (!success) {
        return this.failure(
          `Order ${input.orderId} could not be cancelled. It may be shipped, completed, or in a non-cancellable state.`
        );
      }

      // Add cancellation reason as a comment
      if (input.reason || input.notes) {
        const comment = [input.reason, input.notes].filter(Boolean).join(" — ");
        await this.client.post(`orders/${input.orderId}/comments`, {
          statusHistory: {
            comment: `Cancelled via onX: ${comment}`,
            is_customer_notified: input.notifyCustomer ? 1 : 0,
            is_visible_on_front: 0,
          },
        });
      }

      const order = await this.client.get<M2Order>(`orders/${input.orderId}`);
      return this.success({ order: mapM2OrderToOnx(order, this.vendorNamespace) as Order });
    } catch (error: unknown) {
      return this.failure(this.wrapError("cancelOrder", error));
    }
  }

  async updateOrder(input: UpdateOrderInput): Promise<OrderResult> {
    try {
      const sourceId = input.id;

      // Handle hold/unhold via status
      if (input.updates.status === "holded" || input.updates.status === "on_hold") {
        await this.client.post(`orders/${sourceId}/hold`, {});
      } else if (input.updates.status === "unhold") {
        await this.client.post(`orders/${sourceId}/unhold`, {});
      }

      // Add comment if provided
      if (input.updates.orderNote) {
        await this.client.post(`orders/${sourceId}/comments`, {
          statusHistory: {
            comment: input.updates.orderNote,
            is_customer_notified: 0,
            is_visible_on_front: 0,
          },
        });
      }

      // Update billing address if provided
      if (input.updates.billingAddress) {
        const existingOrder = await this.client.get<M2Order>(`orders/${sourceId}`);
        if (existingOrder.billing_address) {
          const addr = input.updates.billingAddress;
          const updatedAddr = {
            ...existingOrder.billing_address,
            ...(addr.firstName && { firstname: addr.firstName }),
            ...(addr.lastName && { lastname: addr.lastName }),
            ...(addr.company && { company: addr.company }),
            ...(addr.address1 && { street: [addr.address1, addr.address2 || ""] }),
            ...(addr.city && { city: addr.city }),
            ...(addr.stateOrProvince && { region_code: addr.stateOrProvince }),
            ...(addr.zipCodeOrPostalCode && { postcode: addr.zipCodeOrPostalCode }),
            ...(addr.country && { country_id: addr.country }),
            ...(addr.phone && { telephone: addr.phone }),
            ...(addr.email && { email: addr.email }),
          };
          await this.client.put(`orders/${sourceId}`, {
            entity: { entity_id: parseInt(sourceId, 10), billing_address: updatedAddr },
          });
        }
      }

      const order = await this.client.get<M2Order>(`orders/${sourceId}`);
      return this.success({ order: mapM2OrderToOnx(order, this.vendorNamespace) as Order });
    } catch (error: unknown) {
      return this.failure(this.wrapError("updateOrder", error));
    }
  }

  async getOrders(input: GetOrdersInput): Promise<FulfillmentToolResult<{ orders: Order[] }>> {
    try {
      const extraFilters: Array<{ field: string; value: string; conditionType: string }> = [];

      if (input.ids?.length) extraFilters.push(idsFilter("entity_id", input.ids));
      if (input.externalIds?.length) extraFilters.push(idsFilter("ext_order_id", input.externalIds));
      if (input.statuses?.length) extraFilters.push(idsFilter("state", input.statuses));
      if (input.names?.length) extraFilters.push(idsFilter("increment_id", input.names));

      const criteria = buildSearchCriteria({ ...input, extraFilters });
      const result = await this.client.get<MagentoListResponse<M2Order>>("orders", criteria);
      const includeLineItems = input.includeLineItems !== false;

      const orders = (result.items || []).map((o) => {
        const mapped = mapM2OrderToOnx(o, this.vendorNamespace);
        if (!includeLineItems) {
          delete mapped.lineItems;
        }
        return mapped as Order;
      });

      return this.success({ orders });
    } catch (error: unknown) {
      return this.failure(this.wrapError("getOrders", error));
    }
  }

  private mapOnxAddressToM2(addr: OnxAddress, email: string) {
    return {
      firstname: addr.firstName || "Guest",
      lastname: addr.lastName || "Customer",
      company: addr.company,
      street: [addr.address1 || "", addr.address2 || ""].filter(Boolean),
      city: addr.city || "",
      region_code: addr.stateOrProvince,
      postcode: addr.zipCodeOrPostalCode || "00000",
      country_id: addr.country || "US",
      telephone: addr.phone || "0000000000",
      email: addr.email || email,
    };
  }
}
