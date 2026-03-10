/**
 * Fulfillment mapper: Magento 2 shipment -> onX Fulfillment shape.
 *
 * Maps to the onX FulfillmentCoreSchema and ShippingInfo fields including
 * line items, tracking numbers, shipping address, and carrier details.
 */

import type { M2Shipment, M2ShipmentTrack } from "../models/index.js";

export function mapShipmentToOnxFulfillment(s: M2Shipment, vendorNs: string): Record<string, unknown> {
  const lineItems = (s.items || []).map((item) => ({
    id: String(item.entity_id || ""),
    sku: item.sku,
    quantity: item.qty,
    name: item.name || "",
  }));

  const tracks = s.tracks || [];
  const primaryTrack = tracks[0];

  // Extract shipping address from the shipment if available
  const shippingAddress = s.shipping_address ? {
    firstName: s.shipping_address.firstname,
    lastName: s.shipping_address.lastname,
    company: s.shipping_address.company,
    address1: s.shipping_address.street?.[0] || "",
    address2: s.shipping_address.street?.[1] || "",
    city: s.shipping_address.city,
    stateOrProvince: s.shipping_address.region_code || s.shipping_address.region,
    zipCodeOrPostalCode: s.shipping_address.postcode,
    country: s.shipping_address.country_id,
    phone: s.shipping_address.telephone,
    email: s.shipping_address.email,
  } : undefined;

  return {
    id: String(s.entity_id),
    orderId: String(s.order_id),
    status: "shipped",

    // Line items
    lineItems,
    trackingNumbers: tracks.map((t: M2ShipmentTrack) => t.track_number),

    // ShippingInfo fields
    shippingAddress,
    shippingCarrier: primaryTrack?.title || undefined,
    shippingClass: undefined,
    shippingCode: primaryTrack?.carrier_code || undefined,
    shippingNote: undefined,
    shippingPrice: undefined,
    giftNote: undefined,
    incoterms: undefined,

    // FulfillmentCoreSchema additional fields
    locationId: s.extension_attributes?.source_code || undefined,
    expectedDeliveryDate: undefined,
    expectedShipDate: undefined,
    shipByDate: undefined,

    tags: [],
    customFields: [
      { name: `${vendorNs}:shipment_id`, value: String(s.entity_id) },
      { name: `${vendorNs}:increment_id`, value: s.increment_id || "" },
    ],

    createdAt: s.created_at,
    updatedAt: s.updated_at,
  };
}
