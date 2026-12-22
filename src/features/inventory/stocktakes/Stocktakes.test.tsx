import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, branchB, defaultInventoryResponse, failure, ingredientId, inventoryView, json, mockInventory, otherId, page, receiptId, tenantId, token } from "@/test/inventory-fixtures";
import { WarehousePage } from "../pages/InventoryPages";
import { loadPeriod, periods, reconcile } from "./api";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

// MOCK: verified inventory branch, stocktake and reconciliation contract.
const line = { detailId: otherId, ingredientId, name: "Bột", baseUnit: "kg", systemQty: 8,
  snapshotUnits: { kg: 1, bao: 5 }, parts: [] };
const base = { stocktakeId: receiptId, branchId: branchA, tenantId, roundId: ingredientId, scope: "ALL",
  snapshotAt: "2026-12-10T00:00:00Z", version: 2, status: "OPEN", thresholdMode: "SHADOW_UNCONFIGURED", details: [line] };
const counted = { ...line, countedQty: 9, diffQty: 1 };
const submitted = { ...base, status: "SUBMITTED", details: [counted] };
const quote = { ...submitted, fingerprint: "review-2", managerParticipated: false,
  lines: [{ ...counted, currentQty: 11, changesSinceSnapshot: 3, projectedQty: 12, postingCost: 1000, valuationStatus: "KNOWN" }] };
const click = async (text: string) => fireEvent.click(await screen.findByText(text));
function login(role = "STOREKEEPER") { startSession(token({ role, branch_id: branchA })); }

it("counts in a snapshot unit with explicit physical reconciliation and no manager actions", async () => {
  login();
  const writes: RequestInit[] = [];
  mockInventory(async (url, opts) => {
    const path = new URL(url).pathname;
    if (!path.includes("/stocktakes")) return defaultInventoryResponse(url, opts);
    if (opts?.method === "PUT") {
      writes.push(opts);
      return json({ ...base, version: 3, details: [counted] });
    }
    return json(path.endsWith("/stocktakes") ? page([base]) : base);
  });
  inventoryView(<WarehousePage />);
  await click("Kiểm kê");
  fireEvent.click(await screen.findByText(/Tất cả · Đang đếm/));
  const search = await screen.findByLabelText("Tìm nguyên liệu");
  fireEvent.change(search, { target: { value: "BOT" } });
  fireEvent.keyDown(search, { key: "Enter" });
  await click("Nhập số đếm");
  expect(search).toBeDisabled();
  const fields = [["Khu vực kiểm kê", "Kho 1"], ["Số lượng thực tế", "2"], ["Đơn vị", "bao"],
    ["Thời điểm đếm", "2026-12-11T12:00"], ["Mã phiếu hoặc thông tin đối chiếu", "KK-1"], ["Lý do chênh lệch", "COUNT_ERROR"]];
  for (const [label, value] of fields) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.change(screen.getByLabelText(/Số lượng tăng hoặc giảm/), { target: { value: "1" } });
  await click("Lưu kết quả kiểm kê");
  await screen.findByText(/Đếm quy đổi 9/);
  expect(writes).toHaveLength(1);
  expect(new Headers(writes[0].headers).get("If-Match")).toBe('"' + receiptId + ':2"');
  expect(bodyOf(writes[0])).toEqual({ parts: [{ locationKey: "Kho 1", quantity: 2, unitName: "bao",
    observedAt: expect.any(String), netPhysicalChange: 1, reconciliationReference: "KK-1" }], reasonCode: "COUNT_ERROR" });
  expect(screen.queryByText("Hủy đợt kiểm kê")).toBeNull();
});

it.each(["OWNER", "MANAGER"])("binds approval to the actual review and prevents participating manager approval (%s)", async role => {
  login(role);
  const writes: RequestInit[] = [];
  mockInventory(async (url, opts) => {
    const path = new URL(url).pathname;
    if (!path.includes("/stocktakes")) return defaultInventoryResponse(url, opts);
    if (path.endsWith("/review")) return json({ ...quote, managerParticipated: true });
    if (path.endsWith("/approve") && opts) {
      writes.push(opts);
      return failure("Đã thay đổi", 409);
    }
    return json(path.endsWith("/stocktakes") ? page([submitted]) : submitted);
  });
  inventoryView(<WarehousePage />);
  await click("Kiểm kê");
  fireEvent.click(await screen.findByText(/Tất cả · Chờ duyệt/));
  await click("Xem đối soát");
  await screen.findByText(/Dự kiến 12/);
  if (role === "MANAGER") {
    expect(screen.queryByText("Duyệt và cân bằng kho")).toBeNull();
    return;
  }
  fireEvent.change(screen.getByLabelText(/Mã xác nhận/), { target: { value: "ĐS-1" } });
  await click("Duyệt và cân bằng kho");
  await screen.findByText(/Tải lại trước khi tiếp tục/);
  expect(screen.getByText("Duyệt và cân bằng kho")).toBeDisabled();
  expect(new Headers(writes[0].headers).get("Idempotency-Key")).toBeTruthy();
  expect(bodyOf(writes[0])).toEqual({ reviewFingerprint: quote.fingerprint, valuation: { unitCostOverrides: {} }, physicalReconciliationReference: "ĐS-1" });
});

it("rejects foreign scope, wrong detail or stale round before use", async () => {
  login();
  const signal = new AbortController().signal;
  mockInventory(async () => json(page([{ ...base, branchId: branchB }])));
  await expect(periods(0, signal)).rejects.toMatchObject({ status: 403 });
  mockInventory(async () => json(submitted));
  const period = await loadPeriod(receiptId, signal);
  for (const response of [{ ...quote, lines: [] }, { ...quote, roundId: branchA }]) {
    mockInventory(async () => json(response));
    await expect(reconcile(period, { unitCostOverrides: {} }, signal)).rejects.toMatchObject({ status: 409 });
  }
});

it("rejects with a reason and starts a fresh round using the returned version", async () => {
  login("MANAGER");
  const writes: RequestInit[] = [];
  mockInventory(async (url, opts) => {
    const path = new URL(url).pathname;
    if (!path.includes("/stocktakes")) return defaultInventoryResponse(url, opts);
    if (opts?.method === "POST") {
      writes.push(opts);
      return json(path.endsWith("/reject") ? { ...submitted, status: "OPEN", version: 3 }
        : { ...base, roundId: branchB, version: 4 });
    }
    return json(path.endsWith("/stocktakes") ? page([submitted]) : submitted);
  });
  inventoryView(<WarehousePage />);
  await click("Kiểm kê");
  fireEvent.click(await screen.findByText(/Tất cả · Chờ duyệt/));
  for (const label of ["Từ chối", "Bắt đầu lượt đếm mới"]) {
    await click(label);
    fireEvent.change(await screen.findByLabelText("Lý do"), { target: { value: "Đối chiếu lại" } });
    await click("Xác nhận · " + label);
    await screen.findByText("Đã lưu · Đang đếm");
  }
  await screen.findByText(/0\/1 dòng đã đếm/);
  expect(writes.map(w => bodyOf(w))).toEqual([{ reason: "Đối chiếu lại" }, { reason: "Đối chiếu lại" }]);
  expect(new Headers(writes[1].headers).get("If-Match")).toBe('"' + receiptId + ':3"');
});

it("retains a create key on explicit retry and stops at the source certification gate", async () => {
  login();
  const writes: RequestInit[] = [];
  mockInventory(async (url, opts) => {
    if (!url.includes("/stocktakes")) return defaultInventoryResponse(url, opts);
    if (opts?.method !== "POST") return json(page([]));
    writes.push(opts);
    if (writes.length === 1) return failure("Chưa rõ kết quả", 503);
    return new Response(JSON.stringify({ message: "Chưa xác minh", errors: { errorCode: "LEGACY_SOURCE_UNCERTIFIED" } }),
      { status: 409, headers: { "Content-Type": "application/json" } });
  });
  inventoryView(<WarehousePage />);
  await click("Kiểm kê");
  await click("Bắt đầu kiểm kê");
  await screen.findByText(/Chưa rõ kết quả/);
  await click("Bắt đầu kiểm kê");
  await screen.findByText(/Chưa thể kiểm kê/);
  expect(screen.getByText("Bắt đầu kiểm kê")).toBeDisabled();
  expect(bodyOf(writes[0])).toEqual({ scope: "ALL" });
  const keys = writes.map(w => new Headers(w.headers).get("Idempotency-Key"));
  expect(keys[0]).toBeTruthy();
  expect(keys[0]).toBe(keys[1]);
});
