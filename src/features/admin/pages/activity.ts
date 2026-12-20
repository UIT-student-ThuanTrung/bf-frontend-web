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
export const posActions = {
  REFUND: "Hoàn tiền", REFUND_APPROVAL: "Duyệt hoàn tiền", DISCOUNT_APPROVAL: "Duyệt giảm giá",
  ITEM_APPROVAL: "Duyệt thay đổi món",
};
export const authActions = {
  STAFF_CREATE: "Tạo nhân viên", STAFF_LOCK: "Khóa tài khoản", STAFF_RESTORE: "Mở lại tài khoản",
  STAFF_RESET: "Cấp PIN tạm", STAFF_PIN: "Đổi PIN", STAFF_BRANCH: "Chuyển chi nhánh", STAFF_UNLOCK: "Mở khóa đăng nhập",
  ROLE_CHANGE: "Đổi quyền", DEVICE_REGISTER: "Đăng ký thiết bị", DEVICE_BIND: "Gắn thiết bị",
  DEVICE_REVOKE: "Thu hồi thiết bị",
};
export const priceActions = {
  PRODUCT_PRICE: "Sửa giá sản phẩm", VARIANT_PRICE: "Sửa giá biến thể", BRANCH_PRICE: "Đổi giá chi nhánh",
};
export const actionLabels = { ...actions, ...posActions, ...authActions, ...priceActions };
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
const posEntry = z.object({
  eventKey: z.string().regex(/^(?:REFUND|REFUND_APPROVAL|DISCOUNT_APPROVAL|ITEM_APPROVAL)-[0-9a-f-]{36}$/),
  occurredAt: instant, actorId: id, resourceId: id,
  action: z.enum(["REFUND","REFUND_APPROVAL","DISCOUNT_APPROVAL","ITEM_APPROVAL"]),
  detailId: id.nullish().transform(v => v ?? undefined), deviceId: id.nullish().transform(v => v ?? undefined),
  requesterId: id.nullish().transform(v => v ?? undefined),
  amount: z.number().int().positive().safe().nullish().transform(v => v ?? undefined),
}) satisfies z.ZodType<Schema["Order_PosActivityEntry"]>;
const posResult = result.extend({ entries: posEntry.array().max(50) });
const value = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_/-]{0,100}$/).nullish().transform(v => v ?? undefined);
const authEntry = entry.extend({
  eventKey: z.string().regex(/^(?:[DR]-[0-9]+|S-[a-f0-9-]{36})$/),
  action: z.enum(["STAFF_CREATE","STAFF_BRANCH","STAFF_UNLOCK","STAFF_LOCK","STAFF_RESTORE","STAFF_RESET","STAFF_PIN","ROLE_CHANGE","DEVICE_REGISTER","DEVICE_BIND","DEVICE_REVOKE"]),
  deviceId: id.nullish().transform(v => v ?? undefined), beforeValue: value, afterValue: value,
}) satisfies z.ZodType<Schema["Auth_OwnerActivityEntry"]>;
const authResult = result.extend({ entries: authEntry.array().max(50) }) satisfies z.ZodType<Schema["Auth_OwnerActivityPage"]>;
const priceValue = z.string().regex(/^\d{1,14}(?:\.\d{1,2})?$/).nullish().transform(v => v ?? undefined);
const priceEntry = entry.extend({
  eventKey: z.string().regex(/^P-\d+$/),
  action: z.enum(["PRODUCT_PRICE", "VARIANT_PRICE", "BRANCH_PRICE"]),
  beforeValue: priceValue, afterValue: priceValue,
}) satisfies z.ZodType<Schema["Catalog_PriceActivityEntry"]>;
const priceResult = result.extend({ entries: priceEntry.array().max(50) }) satisfies z.ZodType<Schema["Catalog_PriceActivityPage"]>;
export type Filters = { prices?: boolean; auth?: boolean; pos?: boolean; actor?: string; action?: string; from?: string; to?: string };
type Activity = (z.infer<typeof priceEntry> | z.infer<typeof authEntry> | z.infer<typeof entry> | z.infer<typeof posEntry>) & {
  deviceId?: string; requesterId?: string; amount?: number; beforeValue?: string; afterValue?: string;
};
export const unavailable = "Chưa có dữ liệu";
export function display(value?: string) {
  if (!value) return unavailable;
  return new Map([["ACTIVE","Đang hoạt động"],["LOCKED","Đã khóa"],["UNLOCKED","Đã mở khóa"],["OPEN","Đang đếm"],["SUBMITTED","Chờ duyệt"],["APPROVED","Đã duyệt"],
    ["CANCELLED","Đã hủy"],["UNCOUNTED","Chưa đếm"]]).get(value) ?? value;
}
export async function activity(filters: Filters, page: number, signal: AbortSignal) {
  const claims = getSessionSnapshot()?.claims;
  if (claims?.role !== "OWNER" || !claims.branchId) throw new ApiError("Yêu cầu chủ gian hàng và chi nhánh.", 403);
  const { prices, auth, pos, ...params } = filters;
  const path = prices ? "/api/v1/products/owner-activity" : auth ? "/api/v1/auth/owner-activity" : pos ? "/api/v1/orders/owner-activity" : "/api/v1/inventory/owner-activity";
  const data = (prices ? priceResult : auth ? authResult : pos ? posResult : result).parse(await apiClient(path, { params: { ...params, page }, signal }));
  if (data.tenantId !== claims.tenantId || data.branchId !== claims.branchId || data.entries.some(e =>
    (filters.actor && e.actorId !== filters.actor.toLowerCase()) || (filters.action && e.action !== filters.action)))
    throw new ApiError("Sai phạm vi nhật ký.", 403);
  return { ...data, entries: data.entries as Activity[] };
}

export function activityCsv(rows: Activity[]) {
  const values = rows.map(row => [row.occurredAt, row.actorId, actionLabels[row.action], row.resourceId,
    row.detailId ?? "", row.deviceId ?? unavailable, display(row.beforeValue), display(row.afterValue),
    row.requesterId ?? "", row.amount?.toString() ?? ""]);
  return "\ufeff" + [["Thời điểm UTC", "Nhân viên", "Thao tác", "Đối tượng", "Dòng", "Thiết bị", "Trước", "Sau", "Người yêu cầu", "Số tiền hoàn (đ)"], ...values]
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
  link.download = filters.prices ? "nhat-ky-gia.csv" : filters.auth ? "nhat-ky-tai-khoan.csv" : filters.pos ? "nhat-ky-pos.csv" : "nhat-ky-kho.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return rows.length;
}
