import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionEpoch, getSessionSnapshot } from "@/shared/auth/session";
import type { components } from "@/shared/api/generated/schema";

type Schema = components["schemas"];
export const actions = {
  CREATE: "Tạo kỳ", COUNT: "Đếm kho", SUBMIT: "Gửi duyệt", REJECT: "Từ chối",
  RECOUNT: "Đếm lại", CANCEL: "Hủy kỳ", APPROVE: "Duyệt kiểm kê",
  STOCKTAKE_ADJUST: "Cân bằng tồn", WASTE: "Xuất hủy",
};
const id = z.string().uuid();
const instant = z.string().datetime({ offset: true });
const optional = z.string().regex(/^(?:OPEN|SUBMITTED|APPROVED|CANCELLED|UNCOUNTED|-?\d+(?:\.\d+)?)$/)
  .nullish().transform(v => v ?? undefined);
const entry = z.object({
  eventKey: z.string().regex(/^(?:M-\d+|S-[\da-f-]{36})$/), occurredAt: instant, actorId: id,
  action: z.enum(["CREATE","COUNT","SUBMIT","REJECT","RECOUNT","CANCEL","APPROVE","STOCKTAKE_ADJUST","WASTE"]),
  resourceId: id, detailId: id.nullish().transform(v => v ?? undefined), beforeValue: optional, afterValue: optional,
}) satisfies z.ZodType<Schema["ActivityEntry"]>;
const result = z.object({ tenantId: id, branchId: id, fromInclusive: instant, toExclusive: instant,
  entries: entry.array().max(50), hasMore: z.boolean() }) satisfies z.ZodType<Schema["ActivityPage"]>;
export type Filters = { actor?: string; action?: string; from?: string; to?: string };
type Activity = z.infer<typeof entry>;
export const unavailable = "Chưa có dữ liệu";
export function display(value?: string) {
  if (!value) return unavailable;
  return new Map([["OPEN","Đang đếm"],["SUBMITTED","Chờ duyệt"],["APPROVED","Đã duyệt"],
    ["CANCELLED","Đã hủy"],["UNCOUNTED","Chưa đếm"]]).get(value) ?? value;
}
export async function activity(filters: Filters, page: number, signal: AbortSignal) {
  const claims = getSessionSnapshot()?.claims;
  if (claims?.role !== "OWNER" || !claims.branchId) throw new ApiError("Yêu cầu chủ gian hàng và chi nhánh.", 403);
  const data = result.parse(await apiClient("/api/v1/inventory/owner-activity", { params: { ...filters, page }, signal }));
  if (data.tenantId !== claims.tenantId || data.branchId !== claims.branchId || data.entries.some(e =>
    (filters.actor && e.actorId !== filters.actor.toLowerCase()) || (filters.action && e.action !== filters.action)))
    throw new ApiError("Sai phạm vi nhật ký.", 403);
  return data;
}

export function activityCsv(rows: Activity[]) {
  const values = rows.map(row => [row.occurredAt, row.actorId, actions[row.action], row.resourceId,
    row.detailId ?? "", unavailable, display(row.beforeValue), display(row.afterValue)]);
  return "\ufeff" + [["Thời điểm UTC", "Nhân viên", "Thao tác", "Đối tượng", "Dòng", "Thiết bị", "Trước", "Sau"], ...values]
    .map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(",")).join("\r\n");
}
export async function downloadActivity(filters: Filters, signal: AbortSignal) {
  const epoch = getSessionEpoch();
  const rows: Activity[] = [];
  const seen = new Set<string>();
  let range = filters;
  for (let page = 0; ; page++) {
    if (signal.aborted || epoch !== getSessionEpoch()) throw new DOMException("Đã đổi phiên", "AbortError");
    const data = await activity(range, page, signal);
    if (!page) range = { ...filters, from: data.fromInclusive, to: data.toExclusive };
    for (const row of data.entries) {
      if (seen.has(row.eventKey)) throw new ApiError("Dữ liệu đã thay đổi. Xuất lại.", 409);
      seen.add(row.eventKey);
      rows.push(row);
    }
    if (!data.hasMore) break;
    if (!data.entries.length) throw new ApiError("Trang nhật ký không hợp lệ.", 502);
  }
  if (signal.aborted || epoch !== getSessionEpoch()) throw new DOMException("Đã đổi phiên", "AbortError");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([activityCsv(rows)], { type: "text/csv;charset=utf-8" }));
  link.download = "nhat-ky-kho.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return rows.length;
}
