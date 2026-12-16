import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import type { UserRole } from "@/shared/auth/roles";
import { getSessionEpoch, getSessionSnapshot, registerSessionCleanup } from "@/shared/auth/session";

export const refundOrderId = z.string().uuid();
const money = z.number().int().safe().nonnegative();
const order = z.object({
  orderId: refundOrderId, tenantId: refundOrderId, branchId: refundOrderId,
  version: z.number().int().nonnegative(), createdAt: z.string().datetime({ offset: true }),
  status: z.enum(["DRAFT", "PENDING", "PAID", "PARTIALLY_REFUNDED", "REFUNDED", "CANCELLED"]),
  paidTotal: money, finalPayable: money, balanceDue: money,
  payments: z.array(z.object({ status: z.string(), paymentMethod: z.string(), amount: money })),
}) satisfies z.ZodType<components["schemas"]["Order_View"]>;

export type RefundOrder = z.infer<typeof order>;
export type RefundCommand = {
  orderId: string; version: number; key: string; reason: string; manualQrRefundReference?: string;
};
export const pendingRefunds = new Map<string, RefundCommand>();
registerSessionCleanup(() => pendingRefunds.clear());

export function canRefund(role?: UserRole) { return role === "OWNER" || role === "MANAGER"; }

function scope() {
  const claims = getSessionSnapshot()?.claims;
  if (claims?.profile !== "tenant" || !claims.branchId || !canRefund(claims.role))
    throw new ApiError("Cần phiên quản lý tại chi nhánh để xem đơn hoàn tiền.", 403);
  return claims;
}

function checked(data: unknown, id: string) {
  const value = order.parse(data);
  const context = scope();
  if (value.orderId !== id || value.tenantId !== context.tenantId || value.branchId !== context.branchId)
    throw new ApiError("Không tìm thấy đơn tại chi nhánh hiện tại.", 404);
  return value;
}

function path(id: string) { return "/api/v1/orders/" + refundOrderId.parse(id); }

export function useRefundOrder(orderId: string) {
  const claims = getSessionSnapshot()?.claims;
  return useQuery({
    queryKey: ["pos", "refund-order", claims?.tenantId, claims?.branchId, getSessionEpoch(), orderId],
    enabled: !!orderId, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      scope();
      return checked(await apiClient(path(orderId), { signal }), orderId);
    },
  });
}

export function completedPayments(value: RefundOrder) {
  return value.payments.filter(payment => payment.status === "COMPLETED");
}

export function refundMethod(value: RefundOrder) {
  const payments = completedPayments(value);
  if (value.status !== "PAID" || value.balanceDue !== 0 || value.paidTotal <= 0 ||
      value.paidTotal !== value.finalPayable ||
      payments.reduce((sum, payment) => sum + payment.amount, 0) !== value.paidTotal) return null;
  if (payments.every(payment => payment.paymentMethod === "CASH")) return "CASH";
  if (payments.length === 1 && payments[0]?.paymentMethod === "VIETQR") return "VIETQR";
  return null;
}

export async function submitRefund(command: RefundCommand, signal: AbortSignal) {
  scope();
  const body: components["schemas"]["Order_RefundOrderRequest"] = {
    reason: command.reason, manualQrRefundReference: command.manualQrRefundReference,
  };
  const result = z.object({ order: z.unknown(), operationId: refundOrderId }).parse(
    await apiClient(path(command.orderId) + "/refund", {
      method: "POST", body, signal, idempotencyKey: command.key,
      headers: { "If-Match": '"' + command.version + '"' },
    }),
  );
  const saved = checked(result.order, command.orderId);
  if (saved.status !== "REFUNDED" || saved.version <= command.version)
    throw new Error("Chưa có trạng thái hoàn tiền cuối cùng từ Order.");
  return result.operationId;
}
