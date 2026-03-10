/**
 * Customer service: handles customer retrieval operations.
 *
 * Ports logic from the original get-customers.ts tool file.
 */

import type {
  FulfillmentToolResult,
  Customer,
  GetCustomersInput,
} from "@cof-org/mcp";
import type { M2Customer } from "../models/index.js";
import type { MagentoListResponse } from "../client/magento-client.js";
import { mapM2CustomerToOnx } from "../mappers/customer-mapper.js";
import { buildSearchCriteria, idsFilter } from "../mappers/filter-mappers.js";
import { BaseService } from "./base.service.js";

export class CustomerService extends BaseService {

  async getCustomers(input: GetCustomersInput): Promise<FulfillmentToolResult<{ customers: Customer[] }>> {
    try {
      const extraFilters: Array<{ field: string; value: string; conditionType: string }> = [];
      if (input.ids?.length) extraFilters.push(idsFilter("entity_id", input.ids));
      if (input.emails?.length) extraFilters.push(idsFilter("email", input.emails));

      const criteria = buildSearchCriteria({ ...input, extraFilters });
      const result = await this.client.get<MagentoListResponse<M2Customer>>("customers/search", criteria);
      const customers = (result.items || []).map((c) => mapM2CustomerToOnx(c, this.vendorNamespace) as Customer);

      return this.success({ customers });
    } catch (error: unknown) {
      return this.failure(this.wrapError("getCustomers", error));
    }
  }
}
