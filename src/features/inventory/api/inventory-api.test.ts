import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient, setBeforeAuth, setUnauthorizedHandler } from "@/shared/api/client";
import { endSession, getSessionSnapshot, startSession } from "@/shared/auth/session";
import { branches, selectBranch } from "@/features/inventory/api/branch-api";
import { balance, balances, createIngredient, exportBalances, exportMovements, ingredientDetail, movements, openingStock, patchIngredient, setBarcode } from "@/features/inventory/api/inventory-api";
import { confirmOpeningAttempt, getOpeningAttempt, openingSlot, prepareOpeningAttempt } from "@/features/inventory/api/opening-attempts";
import { balanceRow, bodyOf, branchA, branchB, branchRows, failure, ingredient, ingredientId, json, mockInventory, movement, otherId, page, receiptId, tenantId, token } from "@/test/inventory-fixtures";

const signal = () => new AbortController().signal;
const opening = { confirmKey: "77777777-7777-4777-8777-777777777777", quantity: 2.125, unitCost: 1.25 };
describe("US40/45 canonical API admission", () => {
  beforeEach(() => { endSession(); setBeforeAuth(null); setUnauthorizedHandler(null); startSession(token({ branch_id: branchA })); });
  afterEach(() => { endSession(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it("ETag nguyên bản từ GET được gửi đúng If-Match, không tạo scope headers", async () => {
    const fetcher = mockInventory(); const item = await ingredientDetail(ingredientId, signal());
    await patchIngredient(ingredientId, item.etag, { name: "Tên mới", minStock: 0, isActive: false }, signal());
    const options = fetcher.mock.calls.at(-1)?.[1]; const headers = new Headers(options?.headers);
    expect(headers.get("If-Match")).toBe('"version-1"'); expect(headers.has("Authorization")).toBe(true);
    expect(headers.has("X-Tenant-Id")).toBe(false); expect(headers.has("X-Branch-Id")).toBe(false);
    expect(bodyOf(options)).toEqual({ name: "Tên mới", minStock: 0, isActive: false });
  });
  it("thiếu ETag không gửi PATCH; stale412 được giữ nguyên", async () => {
    const fetcher = mockInventory(async () => failure("Ingredient changed; reload before editing", 412));
    await expect(patchIngredient(ingredientId, null, { name: "Mới" }, signal())).rejects.toMatchObject({ status: 428 }); expect(fetcher).not.toHaveBeenCalled();
    await expect(patchIngredient(ingredientId, '"old"', { name: "Mới" }, signal())).rejects.toMatchObject({ status: 412 }); expect(fetcher).toHaveBeenCalledOnce();
  });
  it.each(["STOREKEEPER", "CASHIER", "SUPER_ADMIN"])("%s không thể ghi qua API helper", async role => {
    endSession(); startSession(token(role === "SUPER_ADMIN" ? { role, tenant_id: undefined, is_platform_admin: true, access_profile: "ADMIN" } : { role, branch_id: branchA }));
    const fetcher = mockInventory();
    await expect(createIngredient({ ingredientCode: "BOT", name: "Bột", baseUnit: "kg", minStock: 0, units: [] }, signal())).rejects.toMatchObject({ status: 403 });
    await expect(patchIngredient(ingredientId, '"v1"', {}, signal())).rejects.toMatchObject({ status: 403 });
    await expect(openingStock(ingredientId, opening, signal())).rejects.toMatchObject({ status: 403 });
    await expect(setBarcode(ingredientId, "01234", signal())).rejects.toMatchObject({ status: 403 }); expect(fetcher).not.toHaveBeenCalled();
  });
  it("không đọc chéo tenant/branch hoặc ingredient từ response sai", async () => {
    mockInventory(async () => json({ ...ingredient, tenantId: otherId }));
    await expect(ingredientDetail(ingredientId, signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json(page([{ ...balanceRow, branchId: branchB }])));
    await expect(balances({}, 0, 20, signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json({ ...balanceRow, ingredientId: otherId }));
    await expect(balance(ingredientId, signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json(page([{ ...movement, ingredientId: otherId }])));
    await expect(movements({ ingredientId }, 0, 20, signal())).rejects.toMatchObject({ status: 502 });
  });
  it("opening đối chiếu receipt đúng key/content/scope, giữ same-key replay", async () => {
    const fetcher = mockInventory(async () => json({ receiptId, ingredientId, tenantId, branchId: branchA, ...opening }));
    const first = await openingStock(ingredientId, opening, signal()); const second = await openingStock(ingredientId, opening, signal());
    expect(first.receiptId).toBe(second.receiptId); expect(fetcher.mock.calls.map(call => bodyOf(call[1]))).toEqual([opening, opening]);
    mockInventory(async () => json({ receiptId, ingredientId, tenantId, branchId: branchA, ...opening, quantity: 3 }));
    await expect(openingStock(ingredientId, opening, signal())).rejects.toMatchObject({ status: 502 });
  });
  it("draft key/nội dung sống qua logout nhưng không dùng cho actor/branch khác", () => {
    const slot = openingSlot(crypto.randomUUID(), tenantId, branchA, ingredientId); const first = prepareOpeningAttempt(slot, 2, 1.25);
    endSession(); startSession(token({ branch_id: branchA }));
    expect(getOpeningAttempt(slot)).toBe(first); expect(prepareOpeningAttempt(slot, 2, 1.25).body.confirmKey).toBe(first.body.confirmKey);
    expect(() => prepareOpeningAttempt(slot, 3, 1.25)).toThrow();
    expect(getOpeningAttempt(openingSlot("other-actor", tenantId, branchA, ingredientId))).toBeUndefined();
    confirmOpeningAttempt(slot, { receiptId, ingredientId, tenantId, branchId: branchA, ...first.body }); expect(first.receipt?.receiptId).toBe(receiptId);
  });
  it("branch response không được lộ tenant khác, timezone sai hoặc cho staff switch", async () => {
    mockInventory(async () => json({ tenantId: otherId, currentBranchId: null, branches: branchRows, canSwitch: true })); await expect(branches(signal())).rejects.toMatchObject({ status: 502 });
    mockInventory(async () => json({ tenantId, currentBranchId: branchA, branches: [{ ...branchRows[0], timezone: "Unknown/Timezone" }], canSwitch: true })); await expect(branches(signal())).rejects.toThrow();
    startSession(token({ role: "STOREKEEPER", branch_id: branchA })); const fetcher = mockInventory(); await expect(selectBranch(branchB, signal())).rejects.toMatchObject({ status: 403 }); expect(fetcher).not.toHaveBeenCalled();
  });
  it("OWNER không có branch trả recoverable empty, staff outside assignment fail closed", async () => {
    startSession(token()); mockInventory(async () => json({ tenantId, currentBranchId: null, branches: [], canSwitch: false })); expect((await branches(signal())).branches).toEqual([]);
    startSession(token({ role: "STOREKEEPER", branch_id: branchA })); mockInventory(async () => json({ tenantId, currentBranchId: branchB, branches: [branchRows[1]], canSwitch: false })); await expect(branches(signal())).rejects.toThrow();
  });
  it("server exchange đổi session branch, không cache token hoặc gửi arbitrary headers", async () => {
    const fetcher = mockInventory(); await selectBranch(branchB, signal());
    expect(getSessionSnapshot()?.claims.branchId).toBe(branchB);
    const options = fetcher.mock.calls[0]?.[1]; expect(bodyOf(options)).toEqual({ branchId: branchB }); expect(new Headers(options?.headers).has("X-Branch-Id")).toBe(false);
  });
});
describe("XLSX auth/epoch/error handling", () => {
  beforeEach(() => { endSession(); setBeforeAuth(null); setUnauthorizedHandler(null); startSession(token({ branch_id: branchA })); });
  afterEach(() => { endSession(); setUnauthorizedHandler(null); vi.unstubAllGlobals(); });
  it("exports dùng đúng filters, không truyền pagination hoặc scope override", async () => {
    const fetcher = mockInventory(); await exportBalances({ q: "Bột", isActive: false, belowMin: true }, signal());
    const url = new URL(fetcher.mock.calls[0][0]); expect(Object.fromEntries(url.searchParams)).toEqual({ q: "Bột", isActive: "false", belowMin: "true" });
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).get("Accept")).toContain("spreadsheetml");
    await exportMovements({ ingredientId, reason: "RECEIPT", from: "2026-12-12T00:00:00Z", to: "2026-12-13T00:00:00Z" }, signal());
    const card = new URL(fetcher.mock.calls[1][0]); expect(card.searchParams.get("from")).toBe("2026-12-12T00:00:00Z"); expect(card.searchParams.has("page")).toBe(false); expect(card.searchParams.has("branchId")).toBe(false);
  });
  it("JSON400 không đi qua success blob; 401 teardown không retry", async () => {
    mockInventory(async () => failure("Export exceeds 10000 rows; narrow the filters", 400)); await expect(exportBalances({}, signal())).rejects.toMatchObject({ status: 400, message: expect.stringContaining("narrow") });
    const unauthorized = vi.fn(endSession); setUnauthorizedHandler(unauthorized); const fetcher = mockInventory(async () => failure("Expired", 401));
    await expect(exportBalances({}, signal())).rejects.toMatchObject({ status: 401 }); expect(unauthorized).toHaveBeenCalledOnce(); expect(fetcher).toHaveBeenCalledOnce();
  });
  it("không tải success200 có content type sai", async () => {
    mockInventory(async () => json({ not: "xlsx" })); await expect(exportBalances({}, signal())).rejects.toMatchObject({ status: 502 });
  });
  it("late blob body sau branch switch bị loại bỏ", async () => {
    let finish: ((blob: Blob) => void) | undefined;
    const reply = new Response(null, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
    vi.spyOn(reply, "blob").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    mockInventory(async () => reply); const pending = apiClient("/api/v1/stock-balances/export", { responseMode: "blob" });
    await Promise.resolve(); await Promise.resolve(); startSession(token({ branch_id: branchB })); finish?.(new Blob(["bytes"]));
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
  it("late JSON error từ epoch trước không xóa phiên mới", async () => {
    let finish: ((value: unknown) => void) | undefined; const reply = failure("Expired", 401);
    vi.spyOn(reply, "json").mockImplementation(() => new Promise(resolve => { finish = resolve; })); const unauthorized = vi.fn(endSession); setUnauthorizedHandler(unauthorized);
    mockInventory(async () => reply); const pending = apiClient("/api/v1/stock-balances/export", { responseMode: "blob" });
    await Promise.resolve(); await Promise.resolve(); startSession(token({ tenant_id: otherId, branch_id: branchB })); finish?.({ message: "Expired" });
    await expect(pending).rejects.toMatchObject({ name: "AbortError" }); expect(unauthorized).not.toHaveBeenCalled(); expect(getSessionSnapshot()?.claims.tenantId).toBe(otherId);
  });
});
