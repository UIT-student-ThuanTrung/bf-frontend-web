import { apiClient } from "@/shared/api/client";

export type OrderStatus = "OPEN" | "PAID" | "REFUNDED" | "CANCELLED";
export type PaymentMethod = "CASH" | "VIETQR" | "CARD" | "MIXED";

export interface VietQrSession {
  sessionId: string;
  orderId: string;
  referenceCode: string;
  amount: number;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  qrDataUrl?: string;
  expiresAt: string;
  status: "PENDING" | "PAID" | "EXPIRED" | "DISCREPANCY";
}

export interface OrderOutboxOperation {
  operationId: string;
  target: "CASHFLOW" | "INVENTORY" | "TABLE";
  eventType: string;
  summary: string;
  attempts: number;
  status: "ACKNOWLEDGED" | "PENDING" | "RETRYING" | "QUARANTINED";
}

export interface OrderRecord {
  orderId: string;
  orderCode: string;
  tableName: string;
  cashierName: string;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  status: OrderStatus;
  version: number;
  paidAt: string;
  operations: OrderOutboxOperation[];
}

export type DiscrepancyType =
  | "REVIEW_UNDERPAID"
  | "REVIEW_OVERPAID"
  | "REVIEW_TRANSFER_TIME"
  | "REVIEW_CLOSED_SHIFT";

export interface VietQrDiscrepancy {
  id: string;
  referenceCode: string;
  orderCode: string;
  tableName: string;
  expectedAmount: number;
  receivedAmount: number;
  type: DiscrepancyType;
  detail: string;
  resolved: boolean;
}

export function createVietQrSession(
  orderId: string,
  amount: number,
  idempotencyKey: string,
): Promise<VietQrSession> {
  return apiClient<VietQrSession>(`/api/v1/orders/${orderId}/vietqr`, {
    method: "POST",
    body: { amount },
    idempotencyKey,
  });
}

export function getOrderOperationStatus(orderId: string, operationId: string): Promise<OrderOutboxOperation> {
  return apiClient<OrderOutboxOperation>(`/api/v1/orders/${orderId}/operations/${operationId}`);
}

export function refundOrder(
  orderId: string,
  body: { reason: string; fundType: "CASH" | "BANK" },
  idempotencyKey: string,
): Promise<OrderRecord> {
  return apiClient<OrderRecord>(`/api/v1/orders/${orderId}/refund`, {
    method: "POST",
    body,
    idempotencyKey,
  });
}

export function listVietQrDiscrepancies(): Promise<VietQrDiscrepancy[]> {
  return apiClient<VietQrDiscrepancy[]>("/api/v1/vietqr/discrepancies");
}

export function reconcileVietQrDiscrepancy(
  id: string,
  action: "APPROVE_RECORD" | "MANUAL_ADJUST",
  note?: string,
): Promise<VietQrDiscrepancy> {
  return apiClient<VietQrDiscrepancy>(`/api/v1/vietqr/discrepancies/${id}/reconcile`, {
    method: "POST",
    body: { action, note },
  });
}
