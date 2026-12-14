import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";
import type { components } from "@/shared/api/generated/schema";

import { reasonLabels } from "@/shared/lib/cancellation-reasons";
import { unavailable } from "./activity";

type Schema = components["schemas"];
export type ReportFilters = { actor?: string; reason?: string; from?: string; to?: string };
const entry = z.object({
  eventId: z.string().uuid(), occurredAt: z.string().datetime({ offset: true }),
  actorId: z.string().uuid(), orderId: z.string().uuid(), itemId: z.string().uuid().nullish(),
  reason: z.enum(["CUSTOMER_CHANGED_MIND","INPUT_ERROR","OUT_OF_STOCK","PREPARATION_ERROR","OTHER"]).nullish(),
  kitchenAcknowledged: z.boolean(),
});
const result = z.object({
  tenantId: z.string().uuid(), branchId: z.string().uuid(),
  fromInclusive: z.string().datetime({ offset: true }), toExclusive: z.string().datetime({ offset: true }),
  entries: z.array(entry).max(50), hasMore: z.boolean(),
});
type Line = z.infer<typeof entry>;
type ContractLine = Schema["Order_CancelledLine"];
export function reasonText(code: ContractLine["reason"] | null) {
  return (code && reasonLabels.get(code)) || unavailable;
}
export function delivery(received: boolean) {
  return received ? "Bếp đã tiếp nhận" : "Chưa xác nhận tiếp nhận";
}
export async function cancellations(filters: ReportFilters, page: number, signal: AbortSignal) {
  const epoch = getSessionEpoch();
  const claims = getSessionSnapshot()?.claims;
  if (claims?.role !== "OWNER" || !claims.branchId) throw new ApiError("Cần quyền chủ gian hàng.", 403);
  const data = result.parse(await apiClient("/api/v1/orders/cancellations", { params: { ...filters, page }, signal }));
  if (epoch !== getSessionEpoch() || data.tenantId !== claims.tenantId || data.branchId !== claims.branchId ||
    data.entries.some(row => (filters.actor && filters.actor.toLowerCase() !== row.actorId) ||
      (filters.reason && filters.reason !== row.reason))) throw new ApiError("Sai phạm vi báo cáo.", 403);
  return data;
}

export function cancellationCsv(rows: Line[]) {
  const values = rows.map(row => [row.occurredAt, row.actorId, row.orderId, row.itemId ?? unavailable,
    reasonText(row.reason), delivery(row.kitchenAcknowledged)]);
  return "\ufeff" + [["Thời điểm UTC", "Nhân viên", "Đơn", "Dòng", "Lý do", "Tiếp nhận hủy"], ...values]
    .map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(",")).join("\r\n");
}

export async function downloadCancellations(filters: ReportFilters, signal: AbortSignal) {
  const epoch = getSessionEpoch();
  const rows: Line[] = [];
  const seen = new Set<string>();
  let range = filters;
  for (let page = 0; ; page++) {
    if (signal.aborted || epoch !== getSessionEpoch()) throw new DOMException("Đã đổi phiên", "AbortError");
    const data = await cancellations(range, page, signal);
    if (!page) range = { ...filters, from: data.fromInclusive, to: data.toExclusive };
    for (const row of data.entries) {
      if (seen.has(row.eventId)) throw new ApiError("Dữ liệu đã thay đổi. Xuất lại.", 409);
      seen.add(row.eventId);
      rows.push(row);
    }
    if (!data.hasMore) break;
    if (!data.entries.length) throw new ApiError("Trang nhật ký không hợp lệ.", 502);
  }
  if (signal.aborted || epoch !== getSessionEpoch()) throw new DOMException("Đã đổi phiên", "AbortError");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([cancellationCsv(rows)], { type: "text/csv;charset=utf-8" }));
  link.download = "huy-mon.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return rows.length;
}
