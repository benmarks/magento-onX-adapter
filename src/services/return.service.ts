/**
 * Return service: handles return creation and retrieval.
 *
 * Ports logic from:
 * - create-return.ts (RMA + credit memo fallback)
 * - get-returns.ts (RMA + credit memo fallback)
 */

import type {
  FulfillmentToolResult,
  ReturnResult,
  Return,
  CreateReturnInput,
  GetReturnsInput,
} from "@cof-org/mcp";
import type { M2Rma, M2CreditMemo } from "../models/index.js";
import type { MagentoListResponse } from "../client/magento-client.js";
import { MagentoApiError } from "../client/magento-client.js";
import {
  mapRmaToOnx,
  mapCreditMemoToOnx,
  mapRmaToOnxReturn,
} from "../mappers/return-mapper.js";
import type { CreateReturnInput as MapperCreateReturnInput } from "../mappers/return-mapper.js";
import { buildSearchCriteria, idsFilter } from "../mappers/filter-mappers.js";
import { BaseService } from "./base.service.js";

export class ReturnService extends BaseService {

  async createReturn(input: CreateReturnInput): Promise<ReturnResult> {
    try {
      const ret = input.return;

      // Try RMA endpoint first (Adobe Commerce)
      try {
        const rma = await this.client.post<M2Rma>("returns", {
          rmaDataInterface: {
            order_id: parseInt(ret.orderId, 10),
            items: ret.returnLineItems.map((item) => ({
              order_item_id: parseInt(item.orderLineItemId, 10),
              qty_requested: item.quantityReturned,
              reason: item.returnReason,
              condition: item.inspection?.conditionCategory || "",
            })),
            comments: ret.customerNote
              ? [{ comment: ret.customerNote, is_customer_notified: true, is_visible_on_front: true }]
              : [],
          },
        });

        // Build mapper-compatible input
        const mapperInput: MapperCreateReturnInput = {
          orderId: ret.orderId,
          returnNumber: ret.returnNumber,
          outcome: ret.outcome,
          returnLineItems: ret.returnLineItems.map((li) => ({
            orderLineItemId: li.orderLineItemId,
            sku: li.sku,
            quantityReturned: li.quantityReturned,
            returnReason: li.returnReason,
            inspection: li.inspection ? {
              conditionCategory: li.inspection.conditionCategory,
              dispositionOutcome: li.inspection.dispositionOutcome,
              note: li.inspection.note,
            } : undefined,
            unitPrice: li.unitPrice,
            refundAmount: li.refundAmount,
            restockFee: li.restockFee,
            name: li.name,
          })),
          exchangeLineItems: ret.exchangeLineItems as Array<Record<string, unknown>> | undefined,
          totalQuantity: ret.totalQuantity,
          returnMethod: ret.returnMethod as Record<string, unknown> | undefined,
          returnShippingAddress: ret.returnShippingAddress as Record<string, unknown> | undefined,
          labels: ret.labels as Array<Record<string, unknown>> | undefined,
          locationId: ret.locationId,
          returnTotal: ret.returnTotal,
          exchangeTotal: ret.exchangeTotal,
          refundAmount: ret.refundAmount,
          refundMethod: ret.refundMethod,
          refundStatus: ret.refundStatus,
          refundTransactionId: ret.refundTransactionId,
          shippingRefundAmount: ret.shippingRefundAmount,
          returnShippingFees: ret.returnShippingFees,
          restockingFee: ret.restockingFee,
          requestedAt: ret.requestedAt,
          receivedAt: ret.receivedAt,
          completedAt: ret.completedAt,
          customerNote: ret.customerNote,
          internalNote: ret.internalNote,
          returnInstructions: ret.returnInstructions,
          declineReason: ret.declineReason,
          statusPageUrl: ret.statusPageUrl,
          tags: ret.tags,
          customFields: ret.customFields,
        };

        return this.success({
          return: mapRmaToOnxReturn(rma, mapperInput, this.vendorNamespace) as Return,
        });
      } catch (rmaError: unknown) {
        // RMA not available — fall back to credit memo (Open Source)
        if (
          rmaError instanceof MagentoApiError &&
          (rmaError.statusCode === 404 || rmaError.statusCode === 403)
        ) {
          const creditmemo = await this.client.post<M2CreditMemo | number>(`order/${ret.orderId}/refund`, {
            items: ret.returnLineItems.map((item) => ({
              order_item_id: parseInt(item.orderLineItemId, 10),
              qty: item.quantityReturned,
            })),
            notify: true,
            comment: {
              comment: ret.customerNote || `Return via onX: ${ret.outcome}`,
              is_visible_on_front: 0,
            },
            arguments: {
              shipping_amount: ret.shippingRefundAmount || 0,
              adjustment_positive: 0,
              adjustment_negative: ret.restockingFee || 0,
            },
          });

          const cmId = typeof creditmemo === "object" ? creditmemo.entity_id : creditmemo;

          return this.success({
            return: {
              id: String(cmId),
              orderId: ret.orderId,
              status: "refunded",
              outcome: ret.outcome,
              returnLineItems: ret.returnLineItems,
              exchangeLineItems: ret.exchangeLineItems || [],
              totalQuantity: ret.totalQuantity || ret.returnLineItems.reduce(
                (sum, li) => sum + li.quantityReturned, 0
              ),
              refundAmount: ret.refundAmount,
              refundMethod: "original_payment",
              refundStatus: "refunded",
              shippingRefundAmount: ret.shippingRefundAmount || 0,
              returnShippingFees: ret.returnShippingFees || 0,
              restockingFee: ret.restockingFee || 0,
              customerNote: ret.customerNote,
              internalNote: ret.internalNote || "RMA not available — processed as credit memo (Magento Open Source)",
              tags: ret.tags || [],
              customFields: [
                ...(ret.customFields || []),
                { name: `${this.vendorNamespace}:return_type`, value: "credit_memo" },
              ],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            } as Return,
          });
        }
        throw rmaError;
      }
    } catch (error: unknown) {
      return this.failure(this.wrapError("createReturn", error));
    }
  }

  async getReturns(input: GetReturnsInput): Promise<FulfillmentToolResult<{ returns: Return[] }>> {
    try {
      // Try RMA endpoint first (Adobe Commerce)
      try {
        return await this.getRmaReturns(input);
      } catch (rmaError: unknown) {
        // RMA not available — fall back to credit memos (Open Source)
        if (
          rmaError instanceof MagentoApiError &&
          (rmaError.statusCode === 404 || rmaError.statusCode === 403)
        ) {
          return await this.getCreditMemoReturns(input);
        }
        throw rmaError;
      }
    } catch (error: unknown) {
      return this.failure(this.wrapError("getReturns", error));
    }
  }

  private async getRmaReturns(input: GetReturnsInput): Promise<FulfillmentToolResult<{ returns: Return[] }>> {
    const extraFilters: Array<{ field: string; value: string; conditionType: string }> = [];
    if (input.ids?.length) extraFilters.push(idsFilter("entity_id", input.ids));
    if (input.orderIds?.length) extraFilters.push(idsFilter("order_id", input.orderIds));
    if (input.statuses?.length) extraFilters.push(idsFilter("status", input.statuses));
    if (input.returnNumbers?.length) extraFilters.push(idsFilter("increment_id", input.returnNumbers));

    const criteria = buildSearchCriteria({ ...input, extraFilters });
    const result = await this.client.get<MagentoListResponse<M2Rma>>("returns", criteria);

    const returns = (result.items || []).map((rma) => mapRmaToOnx(rma, this.vendorNamespace) as Return);
    return this.success({ returns });
  }

  private async getCreditMemoReturns(input: GetReturnsInput): Promise<FulfillmentToolResult<{ returns: Return[] }>> {
    const extraFilters: Array<{ field: string; value: string; conditionType: string }> = [];
    if (input.ids?.length) extraFilters.push(idsFilter("entity_id", input.ids));
    if (input.orderIds?.length) extraFilters.push(idsFilter("order_id", input.orderIds));

    const criteria = buildSearchCriteria({ ...input, extraFilters });
    const result = await this.client.get<MagentoListResponse<M2CreditMemo>>("creditmemos", criteria);

    const returns = (result.items || []).map((cm) => mapCreditMemoToOnx(cm, this.vendorNamespace) as Return);
    return this.success({ returns });
  }
}
