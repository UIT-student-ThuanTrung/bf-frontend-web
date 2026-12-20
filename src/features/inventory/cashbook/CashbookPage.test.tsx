import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, branchB, defaultInventoryResponse, failure, inventoryView, json, mockInventory, receiptId, token } from "@/test/inventory-fixtures";
import { CashbookPage } from "@/features/inventory/cashbook/CashbookPage";
import { boundary, list } from "@/features/inventory/api/cashbook";

// MOCK: canonical UC-37 responses for the authenticated branch.
const auto = { entryId: "9223372036854775806", operationId: receiptId, sourceType: "RECEIPT_PAYMENT", direction: "OUT", fund: "CASH", amount: "12000", category: "Kho", createdAt: "2026-12-13T08:00:00Z", hasAttachment: false, editable: false };
const balances = { cash: "9007199254740993", bank: "150000" };
function renderBook(retry = false) {
  const writes: Record<string, unknown>[] = [];
  const calls = mockInventory(async (url, opts) => {
    const path = new URL(url, "https://test.invalid").pathname;
    if (path.endsWith("/branch-shifts")) return json([{ shiftId: branchB, label: "Quầy chính", openedBy: receiptId,
      deviceId: branchA, openedAt: "2026-12-13T08:00:00Z", status: "OPEN" }]);
    if (path.endsWith("/drawers")) return json([{ shiftId: branchB, label: "Quầy chính" }]);
    if (path.endsWith("/categories")) return json(["Điện"]);
    if (path.endsWith("/manual")) {
      const body = bodyOf(opts); writes.push(body);
      if (retry && writes.length === 1) return failure("Mất kết nối", 503);
      return json({ ...auto, ...body, amount: String(body.amount), sourceType: "MANUAL" });
    }
    if (path.endsWith("/entries/" + auto.entryId)) return json(auto);
    if (path.endsWith("/entries")) return json({ items: [auto], total: 1, page: 0, size: 20, balances, opening: balances, closing: balances });
    return defaultInventoryResponse(url, opts);
  });
  inventoryView(<CashbookPage />);
  return { writes, calls };
}
beforeEach(() => { endSession(); startSession(token({ role: "MANAGER", branch_id: branchA })); });
afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
async function open() {
  const button = await screen.findByRole("button", { name: "Tạo phiếu thu / chi" });
  await waitFor(() => expect(button).toBeEnabled()); fireEvent.click(button);
  const dialog = within(await screen.findByRole("dialog"));
  await dialog.findByLabelText("Két đang mở");
  await dialog.findByText(/Quầy chính · Mở/);
  return dialog;
}
it("filters by branch-local days, preserves int64 identifiers and opens a read-only receipt", async () => {
  const { calls } = renderBook();
  expect(await screen.findByText(/9.007.199.254.740.993 ₫/i, { selector: "strong" })).toBeVisible();
  fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-12-13" } });
  fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-12-13" } });
  fireEvent.change(screen.getByLabelText("Quỹ"), { target: { value: "CASH" } });
  fireEvent.click(screen.getByText("Lọc"));
  await waitFor(() => expect(calls.mock.calls.some(([url]) => {
    const p = new URL(url, "https://test.invalid").searchParams;
    return p.get("from") === "2026-12-12T17:00:00.000Z" && p.get("until") === "2026-12-13T17:00:00.000Z" && p.get("fund") === "CASH";
  })).toBe(true));
  fireEvent.click(await screen.findByText("#" + auto.entryId));
  expect(await screen.findByText("Phiếu đã ghi sổ, chỉ được xem.")).toBeVisible();
  expect(within(screen.getByRole("dialog")).queryByRole("textbox")).toBeNull();
});
it("requires a category and explicit cash drawer, keeps one write identity after an unknown outcome", async () => {
  const { writes } = renderBook(true); const d = await open();
  fireEvent.change(d.getByLabelText("Số tiền (₫)"), { target: { value: "25000" } });
  fireEvent.click(d.getByText("Ghi sổ")); expect(writes).toHaveLength(0);
  fireEvent.change(d.getByLabelText("Két đang mở"), { target: { value: branchB } });
  fireEvent.change(d.getByLabelText("Danh mục phiếu"), { target: { value: "  " } });
  fireEvent.click(d.getByText("Ghi sổ")); await d.findByText("Nhập danh mục để ghi sổ.");
  expect(writes).toHaveLength(0);
  fireEvent.change(d.getByLabelText("Danh mục phiếu"), { target: { value: "Điện" } });
  fireEvent.click(d.getByText("Ghi sổ"));
  fireEvent.click(await d.findByText("Gửi lại phiếu"));
  await screen.findByText(/Đã ghi phiếu/);
  expect(writes).toHaveLength(2); expect(writes[0]).toEqual(writes[1]);
  expect(writes[0]).toMatchObject({ direction: "OUT", amount: 25000, fund: "CASH", shiftId: branchB });
});
it("records bank income with evidence without a drawer", async () => {
  const { writes } = renderBook(); const d = await open();
  fireEvent.change(d.getByLabelText("Quỹ ghi sổ"), { target: { value: "BANK" } });
  fireEvent.change(d.getByLabelText("Loại phiếu"), { target: { value: "IN" } });
  fireEvent.change(d.getByLabelText("Danh mục phiếu"), { target: { value: "Khác" } });
  fireEvent.change(d.getByLabelText("Số tiền (₫)"), { target: { value: "800" } });
  fireEvent.change(d.getByLabelText("Ảnh chứng từ"), { target: { files: [new File(["png"], "a.png", { type: "image/png" })] } });
  fireEvent.click(d.getByText("Ghi sổ")); await screen.findByText(/Đã ghi phiếu/);
  expect(writes[0]).toMatchObject({ fund: "BANK", direction: "IN", shiftId: null, attachment: { contentType: "image/png", content: "cG5n" } });
});
it("rejects a warehouse-only account before requesting financial data", async () => {
  startSession(token({ role: "STOREKEEPER", branch_id: branchA }));
  const fetcher = mockInventory();
  await expect(list({}, new AbortController().signal)).rejects.toMatchObject({ status: 403 });
  expect(fetcher).not.toHaveBeenCalled();
  expect(boundary("", "Asia/Ho_Chi_Minh")).toBeUndefined();
});

it("reverses a locked manual entry once for the original amount in an explicitly selected current drawer", async () => {
  const manual = { ...auto, sourceType: "MANUAL", shiftId: branchA };
  const writes: Record<string, unknown>[] = [];
  mockInventory(async (url, opts) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/categories")) return json([]);
    if (path.endsWith("/drawers")) return json([{ shiftId: branchB, label: "Quầy mới" }]);
    if (path.endsWith("/entries")) return json({ items: [manual], total: 1, page: 0, size: 20, balances, opening: balances, closing: balances });
    if (path.endsWith("/" + manual.entryId)) return json(manual);
    if (path.endsWith("/reversal")) {
      if (opts?.method !== "POST") return json({ eligible: writes.length < 2, reversalId: writes.length < 2 ? null : "22" });
      const body = bodyOf(opts); writes.push(body);
      if (writes.length === 1) return failure("Không rõ kết quả", 503);
      return json({ ...manual, entryId: "22", operationId: body.operationId, shiftId: branchB, direction: "IN", sourceType: "MANUAL_REVERSAL" });
    }
    return defaultInventoryResponse(url, opts);
  });
  inventoryView(<CashbookPage />);
  fireEvent.click(await screen.findByText("#" + manual.entryId));
  fireEvent.click(await screen.findByText("Lập phiếu đối ứng"));
  const drawer = await screen.findByLabelText("Két đang mở");
  fireEvent.change(screen.getByLabelText("Lý do đối ứng"), { target: { value: "Ghi nhầm" } });
  fireEvent.click(screen.getByText("Xác nhận đảo toàn bộ")); expect(writes).toHaveLength(0);
  fireEvent.change(drawer, { target: { value: branchB } });
  fireEvent.click(screen.getByText("Xác nhận đảo toàn bộ"));
  fireEvent.click(await screen.findByText("Gửi lại đúng phiếu đối ứng"));
  await screen.findByText("Đã đối ứng #22");
  expect(writes[0]).toEqual({ operationId: expect.any(String), reason: "Ghi nhầm", shiftId: branchB });
  expect(writes[1]).toEqual(writes[0]);
  expect(screen.queryByText("Lập phiếu đối ứng")).toBeNull();
});
