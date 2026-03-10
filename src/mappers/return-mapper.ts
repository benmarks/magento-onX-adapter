/**
 * Return mapper: Magento 2 RMA / Credit Memo -> onX Return shape.
 *
 * Provides three mappers:
 * - mapRmaToOnx: maps an existing RMA to onX Return shape (get-returns)
 * - mapCreditMemoToOnx: maps a credit memo to onX Return shape (get-returns)
 * - mapRmaToOnxReturn: maps a newly created RMA to onX Return shape (create-return)
 */

import type {
  M2Rma,
  M2RmaItem,
  M2RmaComment,
  M2RmaTrack,
  M2CreditMemo,
  M2CreditMemoItem,
  M2CreditMemoComment,
} from "../models/index.js";

export function mapRmaToOnx(rma: M2Rma, vendorNs: string): Record<string, unknown> {
  const returnLineItems = (rma.items || []).map((item: M2RmaItem) => ({
    id: String(item.entity_id || ""),
    orderLineItemId: String(item.order_item_id),
    sku: item.product_sku || "",
    quantityReturned: item.qty_requested,
    returnReason: item.reason || "",
    inspection: {
      conditionCategory: item.condition || undefined,
      dispositionOutcome: item.resolution || undefined,
      note: "",
    },
    unitPrice: item.product_price || undefined,
    refundAmount: undefined,
    restockFee: undefined,
    name: item.product_name || "",
  }));

  const totalQuantity = returnLineItems.reduce(
    (sum, li) => sum + (li.quantityReturned || 0), 0
  );

  // Extract comments
  const comments = rma.comments || [];
  const customerComments = comments
    .filter((c: M2RmaComment) => c.is_visible_on_front)
    .map((c: M2RmaComment) => c.comment)
    .join("; ");
  const internalComments = comments
    .filter((c: M2RmaComment) => !c.is_visible_on_front)
    .map((c: M2RmaComment) => c.comment)
    .join("; ");

  return {
    id: String(rma.entity_id),
    returnNumber: rma.increment_id,
    orderId: String(rma.order_id),
    status: rma.status || "requested",
    outcome: "refund",

    // Items
    returnLineItems,
    exchangeLineItems: [],
    totalQuantity,

    // Shipping (RMA tracks may not be present)
    returnMethod: undefined,
    returnShippingAddress: undefined,
    labels: (rma.tracks || []).map((track: M2RmaTrack) => ({
      carrier: track.carrier_title || "",
      trackingNumber: track.track_number || "",
    })),
    locationId: undefined,

    // Financial (RMA doesn't store these directly)
    returnTotal: undefined,
    exchangeTotal: undefined,
    refundAmount: undefined,
    refundMethod: undefined,
    refundStatus: undefined,
    refundTransactionId: undefined,
    shippingRefundAmount: undefined,
    returnShippingFees: undefined,
    restockingFee: undefined,

    // Dates
    requestedAt: rma.date_requested,
    receivedAt: undefined,
    completedAt: undefined,

    // Metadata
    customerNote: customerComments || undefined,
    internalNote: internalComments || undefined,
    returnInstructions: undefined,
    declineReason: undefined,
    statusPageUrl: undefined,

    tags: [],
    customFields: [
      { name: `${vendorNs}:return_type`, value: "rma" },
      { name: `${vendorNs}:rma_entity_id`, value: String(rma.entity_id) },
    ],

    createdAt: rma.date_requested,
    updatedAt: rma.date_requested,
  };
}

export function mapCreditMemoToOnx(cm: M2CreditMemo, vendorNs: string): Record<string, unknown> {
  const returnLineItems = (cm.items || []).map((item: M2CreditMemoItem) => ({
    id: String(item.entity_id || ""),
    orderLineItemId: String(item.order_item_id),
    sku: item.sku || "",
    quantityReturned: item.qty,
    returnReason: "",
    unitPrice: item.price || undefined,
    refundAmount: item.row_total || undefined,
    restockFee: undefined,
    name: item.name || "",
  }));

  const totalQuantity = returnLineItems.reduce(
    (sum, li) => sum + (li.quantityReturned || 0), 0
  );

  // Extract comments
  const comments = cm.comments || [];
  const commentText = comments.map((c: M2CreditMemoComment) => c.comment).join("; ");

  return {
    id: String(cm.entity_id),
    returnNumber: cm.increment_id,
    orderId: String(cm.order_id),
    status: "refunded",
    outcome: "refund",

    // Items
    returnLineItems,
    exchangeLineItems: [],
    totalQuantity,

    // Shipping
    returnMethod: undefined,
    returnShippingAddress: undefined,
    labels: [],
    locationId: undefined,

    // Financial
    returnTotal: cm.subtotal,
    exchangeTotal: undefined,
    refundAmount: cm.grand_total,
    refundMethod: "original_payment",
    refundStatus: "refunded",
    refundTransactionId: undefined,
    shippingRefundAmount: cm.shipping_amount || 0,
    returnShippingFees: undefined,
    restockingFee: Math.abs(cm.adjustment_negative || 0),

    // Dates
    requestedAt: cm.created_at,
    receivedAt: undefined,
    completedAt: cm.created_at,

    // Metadata
    customerNote: commentText || undefined,
    internalNote: undefined,
    returnInstructions: undefined,
    declineReason: undefined,
    statusPageUrl: undefined,

    tags: [],
    customFields: [
      { name: `${vendorNs}:return_type`, value: "credit_memo" },
      { name: `${vendorNs}:creditmemo_id`, value: String(cm.entity_id) },
      { name: `${vendorNs}:invoice_id`, value: String(cm.invoice_id || "") },
    ],

    createdAt: cm.created_at,
    updatedAt: cm.updated_at,
  };
}

/**
 * Maps a newly created RMA plus the original create-return input
 * to onX Return shape. Used for the create-return response.
 */
export interface CreateReturnInput {
  orderId: string;
  returnNumber?: string;
  outcome: string;
  returnLineItems: Array<{
    orderLineItemId: string;
    sku: string;
    quantityReturned: number;
    returnReason: string;
    inspection?: {
      conditionCategory?: string;
      dispositionOutcome?: string;
      note?: string;
    };
    unitPrice?: number;
    refundAmount?: number;
    restockFee?: number;
    name?: string;
  }>;
  exchangeLineItems?: Array<Record<string, unknown>>;
  totalQuantity?: number;
  returnMethod?: Record<string, unknown>;
  returnShippingAddress?: Record<string, unknown>;
  labels?: Array<Record<string, unknown>>;
  locationId?: string;
  returnTotal?: number;
  exchangeTotal?: number;
  refundAmount?: number;
  refundMethod?: string;
  refundStatus?: string;
  refundTransactionId?: string;
  shippingRefundAmount?: number;
  returnShippingFees?: number;
  restockingFee?: number;
  requestedAt?: string;
  receivedAt?: string;
  completedAt?: string;
  customerNote?: string;
  internalNote?: string;
  returnInstructions?: string;
  declineReason?: string;
  statusPageUrl?: string;
  tags?: string[];
  customFields?: Array<{ name: string; value: string }>;
}

export function mapRmaToOnxReturn(rma: M2Rma, input: CreateReturnInput, vendorNs: string): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: String(rma.entity_id),
    returnNumber: rma.increment_id || input.returnNumber,
    orderId: input.orderId,
    status: rma.status || "requested",
    outcome: input.outcome,

    // Items
    returnLineItems: input.returnLineItems,
    exchangeLineItems: input.exchangeLineItems || [],
    totalQuantity: input.totalQuantity || input.returnLineItems.reduce(
      (sum, li) => sum + li.quantityReturned, 0
    ),

    // Shipping
    returnMethod: input.returnMethod,
    returnShippingAddress: input.returnShippingAddress,
    labels: input.labels || [],
    locationId: input.locationId,

    // Financial
    returnTotal: input.returnTotal,
    exchangeTotal: input.exchangeTotal,
    refundAmount: input.refundAmount,
    refundMethod: input.refundMethod,
    refundStatus: input.refundStatus || "pending",
    refundTransactionId: input.refundTransactionId,
    shippingRefundAmount: input.shippingRefundAmount || 0,
    returnShippingFees: input.returnShippingFees || 0,
    restockingFee: input.restockingFee || 0,

    // Dates
    requestedAt: rma.date_requested || input.requestedAt || now,
    receivedAt: input.receivedAt,
    completedAt: input.completedAt,

    // Metadata
    customerNote: input.customerNote,
    internalNote: input.internalNote,
    returnInstructions: input.returnInstructions,
    declineReason: input.declineReason,
    statusPageUrl: input.statusPageUrl,

    tags: input.tags || [],
    customFields: [
      ...(input.customFields || []),
      { name: `${vendorNs}:return_type`, value: "rma" },
      { name: `${vendorNs}:rma_entity_id`, value: String(rma.entity_id) },
    ],

    createdAt: rma.date_requested || now,
    updatedAt: rma.date_requested || now,
  };
}
