import { z } from "zod";
import { ApiError, apiClient } from "@/shared/api/client";
import type { components, operations } from "@/shared/api/generated/schema";
import { registerSessionCleanup, getSessionSnapshot } from "@/shared/auth/session";
import { canAccessArea } from "@/shared/auth/roles";
import { uuidString } from "@/shared/lib/uuid-schema";

// SCR-ADM-09, UC-37. Gateway cashbook operations, verified branch from session.
type Schema = components["schemas"];
export type Manual = Schema["Cashflow_ManualCashbookEntry"];
export type Filters = NonNullable<operations["Cashflow_cashbookList"]["parameters"]["query"]>;
const base = "/api/v1/cashbook";
const integer = z.string().regex(/^-?\d+$/);
const balances = z.object({ cash: integer, bank: integer });
const id = z.string().regex(/^[1-9]\d*$/);
const row = z.object({
  entryId: id, operationId: uuidString(), sourceType: z.enum(["MANUAL", "MANUAL_REVERSAL", "ORDER_PAYMENT", "ORDER_REFUND", "RECEIPT_PAYMENT"]),
  direction: z.enum(["IN", "OUT"]), fund: z.enum(["CASH", "BANK"]), amount: integer,
  category: z.string().nullish(), note: z.string().nullish(), shiftId: uuidString().nullish(),
  createdAt: z.string().datetime({ offset: true }), hasAttachment: z.boolean(), editable: z.literal(false),
}) satisfies z.ZodType<Schema["Cashflow_CashbookEntryView"]>;
const page = z.object({ items: z.array(row), total: z.number().int().nonnegative(), page: z.number().int().nonnegative(),
  size: z.number().int().positive(), balances, opening: balances, closing: balances }) satisfies z.ZodType<Schema["Cashflow_CashbookPage"]>;
export type Entry = z.infer<typeof row>;
export function money(amount: string) { return BigInt(amount).toLocaleString("vi-VN") + " ₫"; }
export function formatTime(time: string, zone: string) {
  return new Date(time).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: zone });
}
export function boundary(day: string, zone: string, next = false) {
  if (!day) return undefined;
  const utc = Date.parse(day + "T00:00:00Z") + (next ? 86400000 : 0);
  const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "medium" });
  const wall = Date.parse(fmt.format(utc).replace(" ", "T") + "Z");
  return new Date(utc + (utc - wall)).toISOString();
}
function scope() {
  const claims = getSessionSnapshot()?.claims;
  if (!claims?.branchId || claims.profile !== "tenant" || !canAccessArea(claims.role, "admin")) throw new ApiError("Cần phiên quản lý đúng chi nhánh.", 403);
}
export async function list(params: Filters, signal: AbortSignal) {
  scope();
  return page.parse(await apiClient(base + "/entries", { params, signal }));
}
export async function categories(signal: AbortSignal) {
  scope();
  return z.array(z.string()).parse(await apiClient(base + "/categories", { signal }));
}
export async function detail(key: string, signal: AbortSignal) {
  scope();
  const item = row.parse(await apiClient(base + "/entries/" + id.parse(key), { signal }));
  if (item.entryId !== key) throw new ApiError("Sai mã phiếu.", 502);
  return item;
}
export async function image(key: string, signal: AbortSignal) {
  scope();
  const file = await apiClient(base + "/entries/" + id.parse(key) + "/attachment", { signal, responseMode: "blob", headers: { Accept: "image/png,image/jpeg" } });
  if (!["image/png", "image/jpeg"].includes(file.data.type)) throw new ApiError("Ảnh không hợp lệ.", 502);
  return file.data;
}
export async function save(body: Manual, signal: AbortSignal) {
  scope();
  const saved = row.parse(await apiClient(base + "/manual", { method: "POST", body, signal }));
  if (saved.operationId !== body.operationId || saved.sourceType !== "MANUAL") throw new ApiError("Chưa xác định kết quả lưu.", 502);
  return saved;
}
export function readFile(file: File): Promise<NonNullable<Manual["attachment"]>> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve({ contentType: file.type, content: reader.result.split(",")[1] }) : reject();
    reader.onerror = () => reject();
    reader.readAsDataURL(file);
  });
}
let pending: Manual | undefined;
registerSessionCleanup(() => { pending = undefined; });
export function pendingManual() { return pending; }
export async function submitManual(body: Manual, signal: AbortSignal) {
  signal.throwIfAborted();
  if (pending && pending !== body) throw new ApiError("Cần xác nhận phiếu đang gửi.", 409);
  pending = body;
  try {
    const item = await save(body, signal);
    if (pending === body) pending = undefined;
    return item;
  } catch (error) {
    if (pending === body && error instanceof ApiError && [400, 403, 409, 413, 422].includes(error.status)) pending = undefined;
    throw error;
  }
}

export type Reversal = Schema["Cashflow_ManualReversal"];
const link = z.object({ eligible: z.boolean(), originalId: id.nullish(), reversalId: id.nullish() }) satisfies z.ZodType<Schema["Cashflow_ManualReversalStatus"]>;
function reversalPath(key: string) {
  scope();
  return base + "/entries/" + id.parse(key) + "/reversal";
}
export async function reversalStatus(key: string, signal: AbortSignal) {
  return link.parse(await apiClient(reversalPath(key), { signal }));
}
export async function reverse(original: Entry, body: Reversal, signal: AbortSignal) {
  const result = row.parse(await apiClient(reversalPath(original.entryId), { method: "POST", signal, body }));
  if (result.operationId !== body.operationId || result.sourceType !== "MANUAL_REVERSAL" ||
    result.amount !== original.amount || result.direction === original.direction || result.fund !== original.fund ||
    (result.shiftId ?? undefined) !== body.shiftId) throw new ApiError("Chưa xác định kết quả đối ứng.", 502);
  return result;
}
