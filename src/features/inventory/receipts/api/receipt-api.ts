import { z } from "zod";
import { apiClient, ApiError, type ApiResult } from "@/shared/api/client";
import type { components, paths } from "@/shared/api/generated/schema";
import { getSessionSnapshot } from "@/shared/auth/session";
import { canAccessArea, canManageInventory } from "@/shared/auth/roles";
import { adjustmentSchema, approvalSchema, approverPage, attachmentPath, attachmentSchema, outboxSchema, purchaseReceipt, quoteSchema, receiptPage, settingsSchema, supplierDebtSchema, uuid, type PurchaseReceipt } from "@/features/inventory/receipts/api/receipt-schemas";

// Nguồn: Docs e1d1283 + local C-02 2d39106; SCR-STK-02/03/04, UC-29 addendum2.3.
type Schema = components["schemas"];
export type DraftInput = Schema["DraftInput"];
export type ConfirmInput = Schema["Confirm"];
export type AdjustmentInput = Schema["Input"];
export type ApprovalInput = NonNullable<paths["/api/v1/auth/receipt-approvals"]["post"]["requestBody"]>["content"]["application/json"];
export type PinEnrollment = Schema["Auth_PinEnrollment"];
export type Settings = Schema["Settings"];
const root = "/api/v1/stock-receipts";
const path = (id: string) => `${root}/${uuid.parse(id)}`;
function scope(manager = false) {
  const session = getSessionSnapshot();
  if (!session || session.claims.profile !== "tenant" || !canAccessArea(session.claims.role, "warehouse") || !session.claims.branchId) throw new ApiError("Cần phiên và chi nhánh kho đã xác thực.", 403);
  if (manager && !canManageInventory(session.claims.role)) throw new ApiError("Chỉ chủ cửa hàng hoặc quản lý được thực hiện thao tác này.", 403);
  return session.claims;
}
function checkReceipt(value: unknown, who: ReturnType<typeof scope>, id?: string): PurchaseReceipt {
  const data = purchaseReceipt.parse(value);
  if (data.tenantId !== who.tenantId || data.branchId !== who.branchId || (id && data.receiptId !== id)) throw new ApiError("Phiếu trả về không khớp phạm vi đang làm việc.", 502);
  return data;
}
function version(result: ApiResult<unknown>, who: ReturnType<typeof scope>, id?: string) {
  const receipt = checkReceipt(result.data, who, id); const etag = result.headers.get("ETag");
  if (!etag) throw new ApiError("Không nhận được phiên bản phiếu. Hãy đọc lại kết quả trước khi ghi tiếp.", 502);
  return { receipt, etag };
}
export async function listReceipts(status: string, page: number, size: number, signal: AbortSignal) {
  const who = scope(); const data = receiptPage.parse(await apiClient(root, { params: { status: status || undefined, page, size }, signal }));
  if (data.content.some(row => row.tenantId !== who.tenantId || row.branchId !== who.branchId)) throw new ApiError("Danh sách phiếu không khớp chi nhánh.", 502);
  return data;
}
// SCR-STK-03 v1.1 · Gateway 6357599. Only labels and IDs are public here.
const drawers = z.array(z.object({ shiftId: uuid, label: z.string().trim().min(1) }))
  .refine(rows => new Set(rows.map(row => row.shiftId)).size === rows.length) satisfies z.ZodType<Schema["ReceiptDrawer"][]>;
export async function receiptDrawers(signal: AbortSignal) {
  scope();
  return drawers.parse(await apiClient("/api/v1/stock-receipts/drawers", { signal }));
}
export async function getReceipt(id: string, signal: AbortSignal) {
  const who = scope(); return version(await apiClient(path(id), { signal, responseMode: "metadata" }), who, id);
}
export async function createReceipt(body: DraftInput, key: string, signal: AbortSignal) {
  const who = scope(); const result = await apiClient(root, { method: "POST", body, headers: { "Idempotency-Key": uuid.parse(key) }, signal, responseMode: "metadata" });
  if (result.status !== 201) throw new ApiError("Máy chủ chưa xác nhận kết quả tạo phiếu hợp lệ.", 502);
  return version(result, who);
}
export async function saveReceipt(id: string, etag: string, body: DraftInput, signal: AbortSignal) {
  const who = scope(); if (!etag) throw new ApiError("Tải lại phiên bản phiếu trước khi lưu.", 428);
  return version(await apiClient(path(id), { method: "PUT", body, headers: { "If-Match": etag }, signal, responseMode: "metadata" }), who, id);
}
export async function copyReceipt(id: string, key: string, signal: AbortSignal) {
  const who = scope(); return checkReceipt(await apiClient(path(id) + "/copy", { method: "POST", headers: { "Idempotency-Key": uuid.parse(key) }, signal }), who);
}
export async function quoteReceipt(id: string, signal: AbortSignal) {
  scope(); const quote = quoteSchema.parse(await apiClient(path(id) + "/quote", { signal }));
  if (quote.receiptId !== id) throw new ApiError("Đối soát trả về không khớp phiếu.", 502);
  return quote;
}
export async function confirmReceipt(id: string, etag: string, body: ConfirmInput, signal: AbortSignal) {
  const who = scope(); if (!etag) throw new ApiError("Thiếu phiên bản đối soát.", 428);
  const receipt = checkReceipt(await apiClient(path(id) + "/confirm", { method: "POST", body, headers: { "If-Match": etag }, signal }), who, id);
  if (receipt.status !== "CONFIRMED" || receipt.confirmKey !== body.confirmKey) throw new ApiError("Chưa nhận được xác nhận khớp lần gửi. Hãy kiểm tra kết quả trước khi thử lại.", 502);
  return receipt;
}
export async function receiptApprovers(page: number, signal: AbortSignal) { scope(); return approverPage.parse(await apiClient("/api/v1/auth/receipt-approvals/approvers", { params: { page, size: 20 }, signal })); }
export async function approveReceipt(body: ApprovalInput, signal: AbortSignal) {
  const who = scope(); const grant = approvalSchema.parse(await apiClient("/api/v1/auth/receipt-approvals", { method: "POST", body, signal }));
  if (grant.tenantId !== who.tenantId || grant.branchId !== who.branchId || grant.requestedBy !== who.subject || grant.approvedBy !== body.approverId || grant.targetId !== body.targetId || grant.actionType !== body.actionType || grant.fingerprint !== body.fingerprint || Date.parse(grant.expiresAt) <= Date.now()) throw new ApiError("Phê duyệt không khớp phiếu, người yêu cầu hoặc đã hết hạn.", 502);
  return grant;
}
export async function enrollReceiptPin(body: PinEnrollment, signal: AbortSignal) { scope(true); await apiClient("/api/v1/auth/receipt-approvals/pin", { method: "PUT", body, signal }); }
export async function receiptSettings(signal: AbortSignal) { scope(); return settingsSchema.parse(await apiClient("/api/v1/inventory/receipt-settings", { signal })); }
export async function saveReceiptSettings(body: Settings, signal: AbortSignal) { scope(true); return settingsSchema.parse(await apiClient("/api/v1/inventory/receipt-settings", { method: "PUT", body, signal })); }
export function validateImage(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) throw new ApiError("Chọn ảnh PNG/JPEG, lớn hơn 0 và không vượt 5 MiB.", 400);
}
export async function uploadReceiptImage(file: File, signal: AbortSignal) {
  scope(); validateImage(file); const body = new FormData(); body.append("file", file);
  const data = attachmentSchema.parse(await apiClient("/api/v1/inventory/attachments", { method: "POST", body, signal }));
  if (data.invoiceImageUrl !== `/api/v1/inventory/attachments/${data.attachmentId}`) throw new ApiError("Đường dẫn chứng từ không khớp tệp tải lên.", 502);
  return data;
}
export async function downloadReceiptImage(url: string, signal: AbortSignal) {
  scope(); const result = await apiClient(attachmentPath.parse(url), { signal, responseMode: "blob", headers: { Accept: "image/png,image/jpeg" } });
  const type = result.headers.get("Content-Type")?.split(";")[0].trim();
  if (!type || !["image/png", "image/jpeg"].includes(type) || !result.data.size || result.data.size > 5 * 1024 * 1024) throw new ApiError("Máy chủ không trả về ảnh chứng từ hợp lệ.", 502);
  return result.data;
}
export async function adjustmentQuote(original: string, replacement: string, reason: string, signal: AbortSignal) {
  scope(true); const body: Schema["AdjustmentQuote"] = { replacementReceiptId: uuid.parse(replacement), reason };
  return z.string().regex(/^[a-f0-9]{64}$/).parse(await apiClient(path(original) + "/adjustment-quote", { method: "POST", body, signal }));
}
export async function adjustReceipt(original: string, body: AdjustmentInput, signal: AbortSignal) {
  scope(true); const data = adjustmentSchema.parse(await apiClient(path(original) + "/adjust", { method: "POST", body, signal }));
  if (data.originalReceiptId !== original || data.replacementReceiptId !== body.replacementReceiptId || data.confirmKey !== body.confirmKey || data.reason !== body.reason) throw new ApiError("Kết quả điều chỉnh không khớp lần gửi.", 502);
  return data;
}
export async function outboxEvents(status: string, signal: AbortSignal) { scope(true); return outboxSchema.parse(await apiClient(root + "/outbox", { params: { status }, signal })); }
export async function dispatchOutbox(signal: AbortSignal) { scope(true); return z.number().int().nonnegative().parse(await apiClient(root + "/outbox/dispatch", { method: "POST", signal })); }
export async function replayOutbox(id: string, signal: AbortSignal) { scope(true); await apiClient(root + `/outbox/${uuid.parse(id)}/replay`, { method: "POST", signal }); }
export async function supplierDebt(id: string, signal: AbortSignal) {
  const who = scope(); const data = supplierDebtSchema.parse(await apiClient(`/api/v1/suppliers/${uuid.parse(id)}/debt`, { signal }));
  if (data.supplierId !== id || data.branchId !== who.branchId) throw new ApiError("Công nợ không khớp nhà cung cấp/chi nhánh.", 502);
  return data;
}

export type PaymentRequest = { requestId: string; amount: number; fund: string; shiftId?: string };
const payment = z.object({
  paymentId: uuid, requestId: uuid, supplierId: uuid, actorId: uuid,
  amount: z.number().int().positive(), fund: z.enum(["BANK", "CASH"]), shiftId: uuid.nullish().transform(value => value ?? undefined),
  status: z.enum(["PENDING", "DELIVERED", "DEAD"]), createdAt: z.string().datetime({ offset: true }),
}) satisfies z.ZodType<Schema["SupplierPayment"]>;
function paymentsPath(id: string) {
  if (!["OWNER", "STOREKEEPER"].includes(scope().role)) throw new ApiError("Cần quyền thanh toán công nợ.", 403);
  return `/api/v1/suppliers/${uuid.parse(id)}/payments`;
}
export async function supplierPayments(id: string, signal: AbortSignal) {
  return z.array(payment).refine(rows => rows.every(row => row.supplierId === id))
    .parse(await apiClient(paymentsPath(id), { signal }));
}
export async function paySupplier(id: string, body: PaymentRequest, signal: AbortSignal) {
  const actor = scope().subject;
  return payment.refine(row => row.supplierId === id && row.actorId === actor && row.requestId === body.requestId &&
    row.amount === body.amount && row.fund === body.fund && (row.shiftId ?? undefined) === body.shiftId)
    .parse(await apiClient(paymentsPath(id), { method: "POST", body, signal }));
}
