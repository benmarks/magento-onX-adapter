/**
 * Magento 2 REST API types — Order domain.
 *
 * Field names match M2's snake_case convention exactly.
 */

// Shared address type used by orders and shipments.
export interface M2Address {
  firstname?: string;
  lastname?: string;
  company?: string;
  street?: string[];
  city?: string;
  region_code?: string;
  region?: string;
  postcode?: string;
  country_id?: string;
  telephone?: string;
  email?: string;
}

export interface M2OrderItem {
  item_id: number;
  sku: string;
  name?: string;
  qty_ordered: number;
  price: number;
  discount_amount?: number;
  row_total: number;
  product_type?: string;
}

export interface M2Order {
  entity_id: number;
  ext_order_id?: string;
  increment_id: string;
  state: string;
  status: string;
  store_id: number;
  items: M2OrderItem[];
  customer_email: string;
  customer_firstname?: string;
  customer_lastname?: string;
  billing_address?: M2Address;
  order_currency_code: string;
  subtotal: number;
  grand_total: number;
  tax_amount: number;
  discount_amount?: number;
  payment?: { method: string };
  shipping_description?: string;
  shipping_method?: string;
  shipping_amount?: number;
  created_at: string;
  updated_at: string;
  extension_attributes?: {
    shipping_assignments?: Array<{
      shipping?: {
        address?: M2Address;
      };
    }>;
  };
}
