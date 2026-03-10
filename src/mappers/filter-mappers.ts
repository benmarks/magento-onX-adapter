/**
 * Filter mappers: build Magento searchCriteria from onX query parameters.
 *
 * - buildSearchCriteria: converts temporal pagination + extra filters to M2 SearchCriteria
 * - idsFilter: shorthand for building an "in" condition filter
 */

import type { SearchCriteria } from "../client/magento-client.js";

export function buildSearchCriteria(params: {
  updatedAtMin?: string;
  updatedAtMax?: string;
  createdAtMin?: string;
  createdAtMax?: string;
  pageSize?: number;
  skip?: number;
  extraFilters?: Array<{ field: string; value: string; conditionType: string }>;
}): SearchCriteria {
  const filterGroups: SearchCriteria["filterGroups"] = [];

  if (params.createdAtMin) {
    filterGroups.push({ filters: [{ field: "created_at", value: params.createdAtMin, conditionType: "gteq" }] });
  }
  if (params.createdAtMax) {
    filterGroups.push({ filters: [{ field: "created_at", value: params.createdAtMax, conditionType: "lteq" }] });
  }
  if (params.updatedAtMin) {
    filterGroups.push({ filters: [{ field: "updated_at", value: params.updatedAtMin, conditionType: "gteq" }] });
  }
  if (params.updatedAtMax) {
    filterGroups.push({ filters: [{ field: "updated_at", value: params.updatedAtMax, conditionType: "lteq" }] });
  }
  if (params.extraFilters) {
    for (const f of params.extraFilters) {
      filterGroups.push({ filters: [f] });
    }
  }

  const pageSize = params.pageSize || 10;
  const skip = params.skip || 0;
  // M2 uses page-based pagination. Non-aligned skip values are silently rounded
  // to the nearest page boundary. E.g., skip=15, pageSize=10 maps to page 2
  // (offset 10), not offset 15. Consumers should use multiples of pageSize.
  const currentPage = Math.floor(skip / pageSize) + 1;

  return {
    filterGroups: filterGroups.length > 0 ? filterGroups : undefined,
    currentPage,
    pageSize,
    sortOrders: [{ field: "created_at", direction: "DESC" }],
  };
}

export function idsFilter(field: string, ids: string[]) {
  return { field, value: ids.join(","), conditionType: "in" };
}
