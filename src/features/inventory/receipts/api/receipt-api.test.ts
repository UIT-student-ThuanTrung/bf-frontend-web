import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, failure, json, mockInventory, otherId, receiptId, token } from "@/test/inventory-fixtures";
import { actorId, eventId, fingerprint, managerId, receipt, receiptService } from "@/test/receipt-fixtures";
import { approveReceipt, confirmReceipt, createReceipt, dispatchOutbox, downloadReceiptImage, enrollReceiptPin, getReceipt, listReceipts, outboxEvents, receiptSettings, replayOutbox, saveReceipt, saveReceiptSettings, supplierDebt, uploadReceiptImage } from "@/features/inventory/receipts/api/receipt-api";

describe("Receipt API trên canonical contract thật, fixtures MOCK", () => {
  beforeEach(() => { endSession(); startSession(token({ sub: actorId, branch_id: branchA })); });
  afterEach(() => { endSession(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const signal = () => new AbortController().signal;
  it("list/read chặn foreign tenant, branch, receipt và ETag thiếu", async () => {
    mockInventory(async () => json({ ...receipt(), branchId: branchB }, 200, { ETag: '"opaque"' })); await expect(getReceipt(receiptId, signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json({ ...receipt(), receiptId: otherId }, 200, { ETag: '"opaque"' })); await expect(getReceipt(receiptId, signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json(receipt())); await expect(getReceipt(receiptId, signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json({ content: [{ ...receipt(), tenantId: otherId }], page: 0, size: 20, totalElements: 1, totalPages: 1 })); await expect(listReceipts("", 0, 20, signal())).rejects.toMatchObject({ status: 502 });
  });
  it("create201 + exact stable key, save exact server ETag, không gửi identity headers", async () => {
    const service = receiptService([]); mockInventory(service.handler); const key = crypto.randomUUID(); const body = { paymentMode: "PAID", lines: [] };
    const first = await createReceipt(body, key, signal()); const replay = await createReceipt(body, key, signal()); expect(first.receipt.receiptId).toBe(replay.receipt.receiptId);
    await saveReceipt(first.receipt.receiptId, first.etag, body, signal()); const writes = service.state.received.filter(row => ["POST", "PUT"].includes(row.method));
    expect(writes[0].headers.get("Idempotency-Key")).toBe(key); expect(writes[1].headers.get("Idempotency-Key")).toBe(key); expect(writes[2].headers.get("If-Match")).toBe(first.etag);
    expect(writes.every(row => !row.headers.has("X-Tenant-Id") && !row.headers.has("X-Branch-Id") && !row.headers.has("X-User-Id"))).toBe(true);
  });
  it("create thiếu201/ETag không bị nhận là thành công đã xác minh", async () => { mockInventory(async () => json(receipt(), 200, { ETag: '"x"' })); await expect(createReceipt({ paymentMode: "PAID", lines: [] }, crypto.randomUUID(), signal())).rejects.toMatchObject({ status: 502 }); });
  it("missing ETag, unknown IDs và branch thiếu không phát request ghi", async () => { const fetcher = mockInventory(); await expect(saveReceipt(receiptId, "", { paymentMode: "PAID", lines: [] }, signal())).rejects.toMatchObject({ status: 428 }); startSession(token({ sub: actorId })); await expect(getReceipt(receiptId, signal())).rejects.toMatchObject({ status: 403 }); expect(fetcher).not.toHaveBeenCalled(); });
  it("multipart là FormData, browser cấp boundary và authenticated image Accept không phải Excel", async () => {
    const service = receiptService(); const fetcher = mockInventory(service.handler); const file = new File([new Uint8Array([137, 80, 78, 71])], "invoice.png", { type: "image/png" });
    const image = await uploadReceiptImage(file, signal()); const upload = fetcher.mock.calls[0][1]; expect(upload?.body).toBeInstanceOf(FormData); expect(new Headers(upload?.headers).has("Content-Type")).toBe(false); expect(new Headers(upload?.headers).has("Authorization")).toBe(true);
    const blob = await downloadReceiptImage(image.invoiceImageUrl, signal()); expect(blob.size).toBeGreaterThan(0); const download = fetcher.mock.calls[1][1]; expect(new Headers(download?.headers).get("Accept")).toBe("image/png,image/jpeg");
  });
  it("ảnh rỗng/quá5MiB/MIME khác và URL ngoài gateway bị chặn", async () => {
    const fetcher = mockInventory(); for (const file of [new File([], "empty.png", { type: "image/png" }), new File(["x"], "x.svg", { type: "image/svg+xml" }), new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" })]) await expect(uploadReceiptImage(file, signal())).rejects.toMatchObject({ status: 400 });
    await expect(downloadReceiptImage("https://example.invalid/photo.png", signal())).rejects.toThrow(); expect(fetcher).not.toHaveBeenCalled();
  });
  it("ảnh response sai MIME hoặc401 không được hiển thị như PNG", async () => { mockInventory(async () => new Response("<html>error</html>", { headers: { "Content-Type": "text/html" } })); await expect(downloadReceiptImage(`/api/v1/inventory/attachments/${eventId}`, signal())).rejects.toMatchObject({ status: 502 }); mockInventory(async () => failure("Phiên hết hạn", 401)); await expect(downloadReceiptImage(`/api/v1/inventory/attachments/${eventId}`, signal())).rejects.toMatchObject({ status: 401 }); });
  it("confirm cần đúng returned confirmKey và status, không biến DRAFT thành đã ghi kho", async () => { mockInventory(async () => json(receipt())); await expect(confirmReceipt(receiptId, '"etag"', { confirmKey: crypto.randomUUID(), acknowledgeWarnings: true }, signal())).rejects.toMatchObject({ status: 502 }); });
  it("receipt approval đúng6 trường; scope/actor/action/target/fingerprint/TTL được kiểm", async () => {
    const service = receiptService(); mockInventory(service.handler); const body = { approverId: managerId, pin: "2468", targetId: receiptId, actionType: "RECEIPT_PRICE_VARIANCE", fingerprint, reason: "Đã kiểm tra" };
    const grant = await approveReceipt(body, signal()); expect(grant.requestedBy).toBe(actorId);
    mockInventory(async () => json({ ...grant, requestedBy: otherId })); await expect(approveReceipt(body, signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json({ ...grant, actionType: "RECEIPT_ADJUST" })); await expect(approveReceipt(body, signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json({ ...grant, expiresAt: new Date(Date.now() - 1).toISOString() })); await expect(approveReceipt(body, signal())).rejects.toMatchObject({ status: 502 });
  });
  it("STOREKEEPER không gọi PIN/settings/outbox manager endpoints", async () => { startSession(token({ sub: actorId, role: "STOREKEEPER", branch_id: branchA })); const fetcher = mockInventory(); await expect(enrollReceiptPin({ currentCredential: "fake", newPin: "2468" }, signal())).rejects.toMatchObject({ status: 403 }); await expect(saveReceiptSettings({ warningPercent: 20, approvalPercent: 50 }, signal())).rejects.toMatchObject({ status: 403 }); await expect(dispatchOutbox(signal())).rejects.toMatchObject({ status: 403 }); await expect(replayOutbox(eventId, signal())).rejects.toMatchObject({ status: 403 }); await expect(outboxEvents("DEAD", signal())).rejects.toMatchObject({ status: 403 }); expect(fetcher).not.toHaveBeenCalled(); });
  it("công nợ phải đúngsupplier/branch, settings/read dùng actual DTO", async () => { const service = receiptService(); mockInventory(service.handler); expect(await supplierDebt(otherId, signal())).toMatchObject({ branchId: branchA }); expect(await receiptSettings(signal())).toEqual({ warningPercent: 20, approvalPercent: 50 }); mockInventory(async () => json({ supplierId: otherId, branchId: branchB, payableBalance: 0 })); await expect(supplierDebt(otherId, signal())).rejects.toMatchObject({ status: 502 }); });
});
