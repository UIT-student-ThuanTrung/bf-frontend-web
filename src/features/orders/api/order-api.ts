import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import { canAccessArea } from "@/shared/auth/roles";
import { getSessionSnapshot } from "@/shared/auth/session";

const orderStatus = z.enum(["DRAFT", "PENDING", "PAID", "PARTIALLY_REFUNDED", "REFUNDED", "CANCELLED"]);

export const orderStatusLabels = {
  DRAFT: "Đơn nháp",
  PENDING: "Đang xử lý",
  PAID: "Đã thanh toán",
  PARTIALLY_REFUNDED: "Đã hoàn một phần",
  REFUNDED: "Đã hoàn tiền",
  CANCELLED: "Đã hủy",
} satisfies Record<z.infer<typeof orderStatus>, string>;

const orderHistory = z.object({
  tenantId: z.uuid(),
  branchId: z.uuid(),
  page: z.number().int().nonnegative(),
  hasMore: z.boolean(),
  entries: z.array(z.object({
    orderId: z.uuid(),
    status: orderStatus,
    orderType: z.enum(["DINE_IN", "TAKEAWAY"]),
    queueNo: z.string().nullish(),
    createdAt: z.string().datetime({ offset: true }),
    paidTotal: z.number().int().safe().nonnegative(),
  })).max(25),
});

export async function listOrderHistory(page: number, signal: AbortSignal) {
  const claims = getSessionSnapshot()?.claims;
  if (claims?.profile !== "tenant" || !claims.branchId || !canAccessArea(claims.role, "admin")) {
    throw new ApiError("Cần quyền quản lý tại chi nhánh để xem đơn hàng.", 403);
  }
  const result = orderHistory.parse(await apiClient("/api/v1/orders", { params: { page }, signal }));
  if (result.tenantId !== claims.tenantId || result.branchId !== claims.branchId || result.page !== page) {
    throw new ApiError("Danh sách đơn hàng trả về không khớp chi nhánh hoặc trang hiện tại.", 502);
  }
  return result;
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
