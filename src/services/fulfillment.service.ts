/**
 * Fulfillment service: handles order fulfillment and fulfillment retrieval.
 *
 * Ports logic from:
 * - fulfill-order.ts
 * - get-fulfillments.ts
 */

import type {
  FulfillmentToolResult,
  Fulfillment,
  FulfillOrderInput,
  GetFulfillmentsInput,
} from "@cof-org/mcp";
import type { M2Shipment } from "../models/index.js";
import type { MagentoListResponse } from "../client/magento-client.js";
import { mapShipmentToOnxFulfillment } from "../mappers/fulfillment-mapper.js";
import { buildSearchCriteria, idsFilter } from "../mappers/filter-mappers.js";
import { BaseService } from "./base.service.js";

interface ShipmentPayload {
  notify: boolean;
  tracks?: Array<{
    carrier_code: string;
    title: string;
    track_number: string;
  }>;
  comment?: {
    comment: string;
    is_visible_on_front: number;
  };
  arguments?: {
    extension_attributes: { source_code: string };
  };
}

export class FulfillmentService extends BaseService {

  async fulfillOrder(input: FulfillOrderInput): Promise<FulfillmentToolResult<{ fulfillment: Fulfillment }>> {
    try {
      const shipmentPayload: ShipmentPayload = {
        notify: true,
      };

      // Build tracking info from onX fields
      if (input.trackingNumbers.length > 0) {
        shipmentPayload.tracks = input.trackingNumbers.map((num) => ({
          carrier_code: input.shippingCode || input.shippingCarrier || "custom",
          title: input.shippingCarrier || "Carrier",
          track_number: num,
        }));
      }

      // Add comment from shipping note
      if (input.shippingNote) {
        shipmentPayload.comment = {
          comment: input.shippingNote,
          is_visible_on_front: 0,
        };
      }

      // MSI source
      if (input.locationId) {
        shipmentPayload.arguments = {
          extension_attributes: { source_code: input.locationId },
        };
      }

      const shipmentId = await this.client.post<number>(
        `order/${input.orderId}/ship`,
        shipmentPayload
      );

      const shipment = await this.client.get<M2Shipment>(`shipments/${String(shipmentId)}`);

      // Build full onX Fulfillment response
      const tracks = shipment.tracks || [];
      const fulfillment: Record<string, unknown> = {
        id: String(shipment.entity_id),
        orderId: input.orderId,
        status: "shipped",
        lineItems: (shipment.items || []).map((item) => ({
          id: String(item.entity_id || ""),
          sku: item.sku,
          quantity: item.qty,
          name: item.name || "",
        })),
        trackingNumbers: tracks.map((t) => t.track_number),

        // ShippingInfo
        shippingAddress: shipment.shipping_address ? {
          firstName: shipment.shipping_address.firstname,
          lastName: shipment.shipping_address.lastname,
          company: shipment.shipping_address.company,
          address1: shipment.shipping_address.street?.[0] || "",
          address2: shipment.shipping_address.street?.[1] || "",
          city: shipment.shipping_address.city,
          stateOrProvince: shipment.shipping_address.region_code || shipment.shipping_address.region,
          zipCodeOrPostalCode: shipment.shipping_address.postcode,
          country: shipment.shipping_address.country_id,
          phone: shipment.shipping_address.telephone,
          email: shipment.shipping_address.email,
        } : undefined,
        shippingCarrier: tracks[0]?.title || input.shippingCarrier,
        shippingClass: input.shippingClass,
        shippingCode: tracks[0]?.carrier_code || input.shippingCode,
        shippingNote: input.shippingNote,
        shippingPrice: input.shippingPrice,
        giftNote: input.giftNote,
        incoterms: input.incoterms,

        // Additional fields
        locationId: input.locationId || shipment.extension_attributes?.source_code,
        expectedShipDate: input.expectedShipDate,
        expectedDeliveryDate: input.expectedDeliveryDate,
        shipByDate: input.shipByDate,

        tags: input.tags || [],
        customFields: [
          ...(input.customFields || []),
          { name: `${this.vendorNamespace}:shipment_id`, value: String(shipment.entity_id) },
          { name: `${this.vendorNamespace}:increment_id`, value: shipment.increment_id || "" },
        ],

        createdAt: shipment.created_at,
        updatedAt: shipment.updated_at,
      };

      return this.success({ fulfillment: fulfillment as Fulfillment });
    } catch (error: unknown) {
      return this.failure(this.wrapError("fulfillOrder", error));
    }
  }

  async getFulfillments(input: GetFulfillmentsInput): Promise<FulfillmentToolResult<{ fulfillments: Fulfillment[] }>> {
    try {
      const extraFilters: Array<{ field: string; value: string; conditionType: string }> = [];
      if (input.ids?.length) extraFilters.push(idsFilter("entity_id", input.ids));
      if (input.orderIds?.length) extraFilters.push(idsFilter("order_id", input.orderIds));

      const criteria = buildSearchCriteria({ ...input, extraFilters });
      const result = await this.client.get<MagentoListResponse<M2Shipment>>("shipments", criteria);

      const fulfillments = (result.items || []).map((s) =>
        mapShipmentToOnxFulfillment(s, this.vendorNamespace) as Fulfillment
      );

      return this.success({ fulfillments });
    } catch (error: unknown) {
      return this.failure(this.wrapError("getFulfillments", error));
    }
  }
}
