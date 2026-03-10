/**
 * Magento 2 REST API types — Customer domain.
 *
 * Field names match M2's snake_case convention exactly.
 */

export interface M2Region {
  region_code?: string;
  region?: string;
  region_id?: number;
}

export interface M2CustomerAddress {
  default_shipping?: boolean;
  default_billing?: boolean;
  firstname?: string;
  lastname?: string;
  company?: string;
  street?: string[];
  city?: string;
  region?: M2Region;
  postcode?: string;
  country_id?: string;
  telephone?: string;
}

export interface M2Customer {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  addresses?: M2CustomerAddress[];
  created_at: string;
  updated_at: string;
  group_id: number;
  gender?: number;
}
