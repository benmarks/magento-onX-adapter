/**
 * Magento 2 REST API types — Shipment domain.
 *
 * Field names match M2's snake_case convention exactly.
 */

import type { M2Address } from "./order.js";

export interface M2ShipmentItem {
  entity_id?: number;
  sku: string;
  qty: number;
  name?: string;
}

export interface M2ShipmentTrack {
  track_number: string;
  carrier_code?: string;
  title?: string;
  carrier_title?: string;
}

export interface M2Shipment {
  entity_id: number;
  order_id: number;
  increment_id?: string;
  items?: M2ShipmentItem[];
  tracks?: M2ShipmentTrack[];
  shipping_address?: M2Address;
  created_at: string;
  updated_at: string;
  extension_attributes?: {
    source_code?: string;
  };
}
