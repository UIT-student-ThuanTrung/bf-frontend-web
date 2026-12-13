import { z } from "zod";
import type { components } from "@/shared/api/generated/schema";
import { getSessionSnapshot } from "@/shared/auth/session";
import { branchA, branchRows, token, defaultInventoryResponse, ingredientId, json, otherId, page, receiptId, tenantId, bodyOf, failure } from "@/test/inventory-fixtures";
import { purchaseReceipt, type PurchaseReceipt } from "@/features/inventory/receipts/api/receipt-schemas";

// MOCK: API fixtures chỉ cho canonical receipt endpoints/actual DTO đã xác minh;
// không phải bằng chứng chạy backend thật hoặc bút toán môi trường thật.
export const actorId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const managerId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
export const originalId = "77777777-7777-4777-8777-777777777777";
export const eventId = "88888888-8888-4888-8888-888888888888";
export const fingerprint = "a".repeat(64);
export const receipt = (patch: Partial<components["schemas"]["PurchaseReceipt"]> = {}): PurchaseReceipt => purchaseReceipt.parse({
  receiptId, tenantId, branchId: branchA, source: "MANUAL", status: "DRAFT", paymentMode: "PAID", fund: "CASH", totalAmount: 0, version: 0,
  createdBy: managerId, createdAt: "2026-12-12T03:00:00Z", financialStatus: "NONE",
  lines: [{ lineId: "99999999-9999-4999-8999-999999999999", ingredientId, rawName: "Bột mì", purchaseUnit: "kg", quantity: 1, unitPrice: 1000 }], ...patch,
});
const lineInput = z.object({ ingredientId: z.string(), rawName: z.string(), purchaseUnit: z.string(), quantity: z.number(), unitPrice: z.number(), zeroPriceReason: z.string().optional() });
const input = z.object({ supplierId: z.string().optional(), paymentMode: z.enum(["PAID", "DEBT"]), fund: z.enum(["CASH", "BANK"]).optional(), invoiceImageUrl: z.string().optional(), lines: z.array(lineInput) });
export function receiptService(initial: PurchaseReceipt[] = [receipt()]) {
  const rows = new Map(initial.map(row => [row.receiptId, row])); const created = new Map<string, string>();
  const state = { rows, warnings: false, rejectAdjust: false, staleSave: false, dead: false, pinRejected: false, received: [] as { path: string; method: string; body: unknown; headers: Headers }[] };
  const handler = async (url: string, options?: RequestInit): Promise<Response> => {
    const parsed = new URL(url); const path = parsed.pathname; const method = options?.method ?? "GET"; const body = bodyOf(options); const headers = new Headers(options?.headers);
    state.received.push({ path, method, body: options?.body instanceof FormData ? options.body : body, headers });
    if (path === "/api/v1/auth/switch-branch") { const selected = z.string().parse(body.branchId); return json({ accessToken: token({ sub: getSessionSnapshot()?.claims.subject, branch_id: selected }), tokenType: "Bearer", expiresIn: 900, currentBranch: branchRows.find(row => row.branchId === selected) }); }
    if (path === "/api/v1/stock-receipts/drawers" && method === "GET") return json([]);
    if (path === "/api/v1/stock-receipts" && method === "GET") {
      const scope = getSessionSnapshot()?.claims; const status = parsed.searchParams.get("status"); const all = [...rows.values()].filter(row => row.tenantId === scope?.tenantId && row.branchId === scope.branchId && (!status || row.status === status));
      const p = Number(parsed.searchParams.get("page") ?? 0); const size = Number(parsed.searchParams.get("size") ?? 20); return json(page(all.slice(p * size, (p + 1) * size), p, size, all.length));
    }
    if (path === "/api/v1/stock-receipts" && method === "POST") {
      const key = headers.get("Idempotency-Key") ?? ""; let id = created.get(key);
      if (!id) { id = crypto.randomUUID(); const draft = input.parse(body); rows.set(id, receipt({ ...draft, lines: draft.lines.map(line => ({ ...line, lineId: crypto.randomUUID() })), receiptId: id, branchId: getSessionSnapshot()?.claims.branchId ?? branchA })); created.set(key, id); }
      const row = rows.get(id); return json(row, 201, { ETag: `"server-${row?.version}"`, Location: `/api/v1/stock-receipts/${id}` });
    }
    if (path === "/api/v1/stock-receipts/outbox") return json(state.dead && parsed.searchParams.get("status") === "DEAD" ? [{ eventId, receiptId: originalId, status: "DEAD", attempts: 8, nextAttemptAt: "2026-12-12T03:00:00Z" }] : []);
    if (path === `/api/v1/stock-receipts/outbox/${eventId}/replay`) { state.dead = false; return json(null); }
    if (path === "/api/v1/stock-receipts/outbox/dispatch") { const row = rows.get(originalId); if (row) rows.set(originalId, { ...row, financialStatus: "DELIVERED" }); return json(1); }
    const match = path.match(/^\/api\/v1\/stock-receipts\/([0-9a-f-]{36})(.*)$/i);
    if (match) {
      const id = match[1]; const suffix = match[2]; const row = rows.get(id); if (!row) return failure("Receipt not found", 404);
      if (!suffix && method === "GET") return json(row, 200, { ETag: `"server-${row.version}"` });
      if (!suffix && method === "PUT") {
        if (state.staleSave) { state.staleSave = false; rows.set(id, { ...row, version: row.version + 1, lines: row.lines.map(line => ({ ...line, rawName: "Bản máy chủ" })) }); return failure("Dữ liệu phiếu đã thay đổi", 412); }
        const draft = input.parse(body); const saved = receipt({ ...row, ...draft, lines: draft.lines.map(line => ({ ...line, lineId: crypto.randomUUID() })), version: row.version + 1 }); rows.set(id, saved); return json(saved, 200, { ETag: `"server-${saved.version}"` });
      }
      if (suffix === "/copy") { const key = headers.get("Idempotency-Key") ?? ""; let newId = created.get(key); if (!newId) { newId = crypto.randomUUID(); rows.set(newId, receipt({ ...row, receiptId: newId, status: "DRAFT", totalAmount: 0, financialStatus: "NONE", version: 0, confirmedAt: undefined, confirmedBy: undefined, confirmKey: undefined, invoiceImageUrl: undefined, replacementReceiptId: undefined, replacesReceiptId: undefined })); created.set(key, newId); } return json(rows.get(newId)); }
      if (suffix === "/quote") return json({ receiptId: id, version: row.version, fingerprint, settings: { warningPercent: 20, approvalPercent: 50 }, warnings: state.warnings ? [{ ingredientId, baselinePrice: 100, newPrice: 200, changePercent: 100, approvalRequired: true }] : [] });
      if (suffix === "/confirm") { const confirmed = receipt({ ...row, status: "CONFIRMED", confirmKey: z.string().parse(body.confirmKey), confirmedBy: actorId, confirmedAt: "2026-12-12T03:01:00Z", version: row.version + 1, totalAmount: 1000, financialStatus: row.paymentMode === "DEBT" ? "DEBT_RECORDED" : "PENDING", lines: row.lines.map(line => ({ ...line, conversionFactor: 1, baseQuantity: line.quantity, lineTotal: 1000 })) }); rows.set(id, confirmed); return json(confirmed); }
      if (suffix === "/adjustment-quote") return json("b".repeat(64));
      if (suffix === "/adjust") { if (state.rejectAdjust) return failure("Paid receipt adjustments require accounting reconciliation", 409); const replacementId = z.string().parse(body.replacementReceiptId); const replacement = rows.get(replacementId); if (!replacement) return failure("Missing replacement", 404); rows.set(id, { ...row, replacementReceiptId: replacementId, financialStatus: "ADJUSTED" }); rows.set(replacementId, { ...replacement, status: "CONFIRMED", replacesReceiptId: id, confirmKey: z.string().parse(body.confirmKey), confirmedBy: actorId, confirmedAt: "2026-12-12T03:02:00Z", financialStatus: "DEBT_RECORDED" }); return json({ adjustmentId: crypto.randomUUID(), originalReceiptId: id, replacementReceiptId: replacementId, confirmKey: body.confirmKey, reason: body.reason }); }
    }
    if (path === "/api/v1/auth/receipt-approvals/approvers") return json(page([{ approverId: managerId, displayName: "Quản lý thử", roleCode: "MANAGER" }]));
    if (path === "/api/v1/auth/receipt-approvals") {
      if (state.pinRejected) return failure("PIN đang khóa theo máy chủ", 429);
      return json({ requestId: crypto.randomUUID(), tenantId, branchId: getSessionSnapshot()?.claims.branchId ?? branchA, requestedBy: getSessionSnapshot()?.claims.subject ?? actorId, approvedBy: body.approverId, targetId: body.targetId, actionType: body.actionType, fingerprint: body.fingerprint, expiresAt: new Date(Date.now() + 300000).toISOString() });
    }
    if (path === "/api/v1/auth/receipt-approvals/pin") return json(null);
    if (path === "/api/v1/inventory/receipt-settings") return json(method === "PUT" ? body : { warningPercent: 20, approvalPercent: 50 });
    if (path === `/api/v1/suppliers/${otherId}/debt`) return json({ supplierId: otherId, branchId: getSessionSnapshot()?.claims.branchId ?? branchA, payableBalance: 1000 });
    if (path === "/api/v1/inventory/attachments" && method === "POST") return json({ attachmentId: eventId, invoiceImageUrl: `/api/v1/inventory/attachments/${eventId}`, contentType: "image/png", byteLength: 8 });
    if (path === `/api/v1/inventory/attachments/${eventId}`) return new Response(new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    return defaultInventoryResponse(url, options);
  };
  return { state, handler };
}
