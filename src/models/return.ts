/**
 * Magento 2 REST API types — RMA & Credit Memo domain.
 *
 * Field names match M2's snake_case convention exactly.
 */

export interface M2RmaItem {
  entity_id?: number;
  order_item_id: number;
  product_sku?: string;
  qty_requested: number;
  reason?: string;
  condition?: string;
  resolution?: string;
  product_price?: number;
  product_name?: string;
}

export interface M2RmaComment {
  comment: string;
  is_visible_on_front?: boolean;
  is_customer_notified?: boolean;
}

export interface M2RmaTrack {
  carrier_title?: string;
  track_number: string;
}

export interface M2Rma {
  entity_id: number;
  increment_id?: string;
  order_id: number;
  status?: string;
  items?: M2RmaItem[];
  comments?: M2RmaComment[];
  tracks?: M2RmaTrack[];
  date_requested?: string;
}

export interface M2CreditMemoItem {
  entity_id?: number;
  order_item_id: number;
  sku?: string;
  qty: number;
  price?: number;
  row_total?: number;
  name?: string;
}

export interface M2CreditMemoComment {
  comment: string;
}

export interface M2CreditMemo {
  entity_id: number;
  increment_id?: string;
  order_id: number;
  invoice_id?: number;
  items?: M2CreditMemoItem[];
  comments?: M2CreditMemoComment[];
  subtotal?: number;
  grand_total?: number;
  shipping_amount?: number;
  adjustment_negative?: number;
  created_at: string;
  updated_at: string;
}
