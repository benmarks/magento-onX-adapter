/**
 * Product service: handles product and product variant retrieval.
 *
 * Ports logic from:
 * - get-products.ts
 * - get-product-variants.ts
 */

import type {
  FulfillmentToolResult,
  Product,
  ProductVariant,
  GetProductsInput,
  GetProductVariantsInput,
} from "@cof-org/mcp";
import type { M2Product, M2ConfigurableOption, M2CustomAttribute } from "../models/index.js";
import type { MagentoListResponse } from "../client/magento-client.js";
import { mapM2ProductToOnx } from "../mappers/product-mapper.js";
import { mapM2ProductVariantToOnx } from "../mappers/product-variant-mapper.js";
import { buildSearchCriteria, idsFilter } from "../mappers/filter-mappers.js";
import { BaseService } from "./base.service.js";

export class ProductService extends BaseService {

  async getProducts(input: GetProductsInput): Promise<FulfillmentToolResult<{ products: Product[] }>> {
    try {
      // Single SKU lookup uses the direct endpoint
      if (input.skus?.length === 1) {
        const sku = input.skus[0];
        if (sku !== undefined) {
          const product = await this.client.get<M2Product>(`products/${encodeURIComponent(sku)}`);
          return this.success({ products: [mapM2ProductToOnx(product, this.vendorNamespace, this.storeCurrency) as Product] });
        }
      }

      const extraFilters: Array<{ field: string; value: string; conditionType: string }> = [];
      if (input.ids?.length) extraFilters.push(idsFilter("entity_id", input.ids));
      if (input.skus?.length) extraFilters.push(idsFilter("sku", input.skus));

      const criteria = buildSearchCriteria({ ...input, extraFilters });
      const result = await this.client.get<MagentoListResponse<M2Product>>("products", criteria);
      const products = (result.items || []).map((p) => mapM2ProductToOnx(p, this.vendorNamespace, this.storeCurrency) as Product);

      return this.success({ products });
    } catch (error: unknown) {
      return this.failure(this.wrapError("getProducts", error));
    }
  }

  async getProductVariants(input: GetProductVariantsInput): Promise<FulfillmentToolResult<{ productVariants: ProductVariant[] }>> {
    try {
      // If productIds provided, fetch children of each configurable product
      if (input.productIds?.length) {
        const allVariants: ProductVariant[] = [];

        for (const parentId of input.productIds) {
          try {
            // Get the parent product (including configurable_product_options)
            const parentResult = await this.client.get<MagentoListResponse<M2Product>>("products", {
              filterGroups: [{ filters: [{ field: "entity_id", value: parentId, conditionType: "eq" }] }],
              pageSize: 1,
            });

            if (parentResult.items?.length) {
              const parent = parentResult.items[0];
              if (parent) {
                const parentSku = parent.sku;

                // Build option label lookup from configurable_product_options
                const configOptions = parent.extension_attributes?.configurable_product_options || [];
                const optionLabelMap = this.buildOptionLabelMap(configOptions);

                // Fetch configurable product children
                const children = await this.client.get<M2Product[]>(
                  `configurable-products/${encodeURIComponent(parentSku)}/children`
                );

                for (const child of children) {
                  const selectedOptions = this.resolveSelectedOptions(child, configOptions, optionLabelMap);
                  allVariants.push(
                    mapM2ProductVariantToOnx(child, parentId, this.vendorNamespace, this.storeCurrency, selectedOptions) as ProductVariant
                  );
                }
              }
            }
          } catch {
            // Parent may not be configurable — skip
          }
        }

        return this.success({ productVariants: allVariants });
      }

      // Direct SKU or ID lookup
      const extraFilters: Array<{ field: string; value: string; conditionType: string }> = [];
      if (input.ids?.length) extraFilters.push(idsFilter("entity_id", input.ids));
      if (input.skus?.length) extraFilters.push(idsFilter("sku", input.skus));

      // Filter to simple products (which are what M2 uses as variants)
      extraFilters.push({ field: "type_id", value: "simple", conditionType: "eq" });

      const criteria = buildSearchCriteria({ ...input, extraFilters });
      const result = await this.client.get<MagentoListResponse<M2Product>>("products", criteria);
      const variants = (result.items || []).map((p) =>
        mapM2ProductVariantToOnx(p, undefined, this.vendorNamespace, this.storeCurrency) as ProductVariant
      );

      return this.success({ productVariants: variants });
    } catch (error: unknown) {
      return this.failure(this.wrapError("getProductVariants", error));
    }
  }

  /**
   * Build a map of attribute_id -> { label, valueMap: { value_index -> label } }
   * from configurable_product_options.
   */
  private buildOptionLabelMap(configOptions: M2ConfigurableOption[]): Map<number, { label: string; valueMap: Map<number, string> }> {
    const map = new Map<number, { label: string; valueMap: Map<number, string> }>();

    for (const opt of configOptions) {
      const valueMap = new Map<number, string>();
      for (const val of opt.values || []) {
        valueMap.set(val.value_index, String(val.value_index));
      }
      map.set(opt.attribute_id, { label: opt.label, valueMap });
    }

    return map;
  }

  /**
   * Resolve selectedOptions for a child product based on the parent's
   * configurable options. Matches child's custom_attributes to parent option attribute_ids.
   */
  private resolveSelectedOptions(
    child: M2Product,
    configOptions: M2ConfigurableOption[],
    optionLabelMap: Map<number, { label: string; valueMap: Map<number, string> }>
  ): Array<{ name: string; value: string }> {
    const customAttrs = child.custom_attributes || [];
    const selectedOptions: Array<{ name: string; value: string }> = [];

    for (const opt of configOptions) {
      const attrId = opt.attribute_id;
      const optInfo = optionLabelMap.get(attrId);
      if (!optInfo) continue;

      // Find the matching custom attribute on the child
      const attrCode = opt.attribute_code || opt.label?.toLowerCase().replace(/\s+/g, "_");
      const childAttr = customAttrs.find((a: M2CustomAttribute) => a.attribute_code === attrCode);

      if (childAttr) {
        selectedOptions.push({
          name: optInfo.label,
          value: String(childAttr.value),
        });
      }
    }

    return selectedOptions;
  }
}
