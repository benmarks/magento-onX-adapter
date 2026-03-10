/**
 * Inventory service: handles inventory retrieval with MSI + legacy fallback.
 *
 * Ports logic from the original get-inventory.ts tool file.
 */

import type {
  FulfillmentToolResult,
  InventoryItem,
  GetInventoryInput,
} from "@cof-org/mcp";
import type { M2SourceItem, M2StockItem } from "../models/index.js";
import type { MagentoListResponse, SearchCriteria } from "../client/magento-client.js";
import { mapMsiItemToOnx, mapLegacyStockToOnx } from "../mappers/inventory-mapper.js";
import { BaseService } from "./base.service.js";

export class InventoryService extends BaseService {

  async getInventory(input: GetInventoryInput): Promise<FulfillmentToolResult<{ inventory: InventoryItem[] }>> {
    try {
      if (input.skus.length === 0) {
        return this.failure("At least one SKU is required");
      }

      // Try MSI first (M2 2.3+)
      try {
        const inventory = await this.getMsiInventory(input.skus, input.locationIds);
        return this.success({ inventory });
      } catch {
        // Fall back to legacy catalog inventory
        const inventory = await this.getLegacyInventory(input.skus);
        return this.success({ inventory });
      }
    } catch (error: unknown) {
      return this.failure(this.wrapError("getInventory", error));
    }
  }

  private async getMsiInventory(
    skus: string[],
    locationIds: string[] | undefined
  ): Promise<InventoryItem[]> {
    const filters: SearchCriteria = {
      filterGroups: [
        { filters: [{ field: "sku", value: skus.join(","), conditionType: "in" }] },
      ],
      pageSize: skus.length * 10,
    };

    if (locationIds?.length) {
      filters.filterGroups!.push({
        filters: [{ field: "source_code", value: locationIds.join(","), conditionType: "in" }],
      });
    }

    const response = await this.client.get<MagentoListResponse<M2SourceItem>>("inventory/source-items", filters);

    return (response.items || []).map((item) =>
      mapMsiItemToOnx(item, this.vendorNamespace) as InventoryItem
    );
  }

  private async getLegacyInventory(skus: string[]): Promise<InventoryItem[]> {
    const results: InventoryItem[] = [];

    for (const sku of skus) {
      try {
        const stockItem = await this.client.get<M2StockItem>(`stockItems/${encodeURIComponent(sku)}`);
        results.push(
          mapLegacyStockToOnx(sku, stockItem, this.vendorNamespace) as InventoryItem
        );
      } catch {
        // SKU not found in legacy stock — skip
      }
    }

    return results;
  }
}
