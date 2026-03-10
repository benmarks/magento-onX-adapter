/**
 * Magento 2 REST API types — Product domain.
 *
 * Field names match M2's snake_case convention exactly.
 */

export interface M2CustomAttribute {
  attribute_code: string;
  value: string;
}

export interface M2ConfigurableOptionValue {
  value_index: number;
}

export interface M2ConfigurableOption {
  attribute_id: number;
  label: string;
  attribute_code?: string;
  values?: M2ConfigurableOptionValue[];
}

export interface M2CategoryLink {
  category_id: string;
  position?: number;
}

export interface M2MediaGalleryEntry {
  id?: number;
  file: string;
  media_type?: string;
  label?: string;
  position?: number;
  disabled?: boolean;
}

export interface M2Product {
  id: number;
  sku: string;
  name: string;
  status: number;
  price: number;
  weight?: number;
  type_id: string;
  attribute_set_id: number;
  created_at: string;
  updated_at: string;
  custom_attributes?: M2CustomAttribute[];
  media_gallery_entries?: M2MediaGalleryEntry[];
  extension_attributes?: {
    configurable_product_options?: M2ConfigurableOption[];
    category_links?: M2CategoryLink[];
  };
}
