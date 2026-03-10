/**
 * Magento 2 REST API types — Inventory domain.
 *
 * Field names match M2's snake_case convention exactly.
 */

export interface M2SourceItem {
  sku: string;
  source_code: string;
  quantity: number;
}

export interface M2StockItem {
  qty: number;
}
