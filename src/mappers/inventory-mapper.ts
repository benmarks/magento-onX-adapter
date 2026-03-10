/**
 * Inventory mapper: Magento 2 inventory sources -> onX Inventory shape.
 *
 * Supports both MSI (Multi-Source Inventory) and legacy catalogInventory.
 */

import type { M2SourceItem, M2StockItem } from "../models/index.js";

export interface OnxInventoryRecord {
  sku: string;
  locationId: string;
  available: number;
  onHand: number;
  unavailable: number;
  tenantId: string;
}

export function mapMsiItemToOnx(item: M2SourceItem, tenantId: string): OnxInventoryRecord {
  return {
    sku: item.sku,
    locationId: item.source_code,
    available: item.quantity,
    onHand: item.quantity,
    unavailable: 0,
    tenantId,
  };
}

export function mapLegacyStockToOnx(sku: string, stockItem: M2StockItem, tenantId: string): OnxInventoryRecord {
  return {
    sku,
    locationId: "default",
    available: stockItem.qty,
    onHand: stockItem.qty,
    unavailable: 0,
    tenantId,
  };
}
