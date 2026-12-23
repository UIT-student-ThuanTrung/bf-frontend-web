import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, branchB, failure, inventoryView, json, mockInventory, otherId, receiptId, token } from "@/test/inventory-fixtures";
import { CounterWorkspace } from "./CounterWorkspace";
import { BranchShifts, ShiftReport } from "./ShiftReports";

// MOCK: UC-35/36, canonical Cashflow responses for the bound POS.
const statement = { shiftId: branchB, deviceId: receiptId, label: "Quầy 1", openedBy: otherId, closedBy: otherId,
  openedAt: "2026-12-13T06:00:00Z", countedAt: "2026-12-13T12:00:00Z", opening: "1000", income: "100", expense: "50",
  expected: "1050", counted: "1000", variance: "-50", note: "Thiếu", orders: 4, cancelled: 1,
  cash: "100", vietqr: "300", card: "450", other: "40", discounts: "20", refunds: "10" };
afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
it("shows order counts on printed reports, preserving zero and missing historical counts", () => {
  const { rerender } = render(<ShiftReport data={statement} status="LOCKED" />);
  expect(screen.getByText("Chưa có dữ liệu phân loại")).toBeTruthy();
  expect(screen.queryByText(/Tại bàn/)).toBeNull();
  rerender(<ShiftReport data={{ ...statement, dineInOrders: 0, takeawayOrders: 4 }} status="LOCKED" />);
  expect(screen.getByText("Tại bàn 0 · Mang đi 4").closest(".shift-report")).toBeTruthy();
  expect(screen.getByText("Tổng đơn 4 · Đơn hủy 1")).toBeTruthy();
  expect(screen.getByText("Giao hàng · Chưa hỗ trợ")).toBeTruthy();
  expect(screen.queryByText("Chưa có dữ liệu phân loại")).toBeNull();
});
function cashier(status: string, blocked = false) {
  startSession(token({ role: "CASHIER", sub: otherId, branch_id: branchA }));
  const posts: Record<string, unknown>[] = [];
  const current = { status, deviceId: receiptId, configured: true, suggestedCash: "1000", shiftId: branchB, openingCash: "900", openingNote: "Thiếu" };
  mockInventory(async (url, options) => {
    if (url.endsWith("/reports")) return json(current.status === "VARIANCE_REVIEW" ? [{ status: current.status, statement: { ...statement, dineInOrders: 1, takeawayOrders: 3 } }] : []);
    if (url.endsWith("/closing")) return blocked ? failure("Còn đơn treo", 409) : json({ shiftId: branchB, blind: true, expectedCash: null });
    if (options?.method === "POST") {
      const body = bodyOf(options); posts.push(body);
      if (url.endsWith("/close")) {
        if (!body.note) return failure("Cần giải trình", 409);
        current.status = "VARIANCE_REVIEW"; return json({ status: current.status, statement: { ...statement, dineInOrders: 1, takeawayOrders: 3 } });
      }
      if (status === "IDLE" && posts.length === 1) return failure("Mất kết nối", 503);
      current.status = "OPEN"; current.shiftId = String(body.operationId);
    }
    return json(current);
  });
  inventoryView(<CounterWorkspace disabled={false} device={receiptId} />);
  return posts;
}
it("records opening discrepancy and retries the same operation after a lost acknowledgement", async () => {
  const posts = cashier("IDLE");
  fireEvent.change(await screen.findByLabelText(/Tiền đầu ca/), { target: { value: "900" } });
  fireEvent.click(screen.getByText("Mở ca")); expect(posts).toHaveLength(0);
  fireEvent.change(screen.getByLabelText(/Ghi chú đầu ca/), { target: { value: "Thiếu" } });
  fireEvent.click(screen.getByText("Mở ca"));
  fireEvent.click(await screen.findByText("Gửi lại đúng yêu cầu"));
  await screen.findByText("Chốt ca / Bàn giao");
  expect(posts[1]).toEqual(posts[0]);
  expect(posts[0]).toMatchObject({ amount: "900", note: "Thiếu", operationId: expect.any(String) });
});
it("resumes the exact prepared drawer after reload", async () => {
  const posts = cashier("PREPARED");
  fireEvent.click(await screen.findByText(/Tiếp tục mở ca/));
  await screen.findByText("Chốt ca / Bàn giao");
  expect(posts).toEqual([{ amount: "900", operationId: branchB, note: "Thiếu" }]);
});
it("keeps an occupied drawer read-only", async () => {
  cashier("OCCUPIED"); await screen.findByText(/nhân viên khác/);
  expect(screen.queryByRole("textbox")).toBeNull();
});
it("does not present the count form before unpaid orders are resolved", async () => {
  const posts = cashier("OPEN", true);
  fireEvent.click(await screen.findByText("Chốt ca / Bàn giao"));
  await screen.findByText("Còn đơn treo");
  expect(screen.queryByText("Xác nhận chốt ca")).toBeNull(); expect(posts).toHaveLength(0);
});
it("conceals expected cash, retains count on rejection and prints the submitted statement", async () => {
  const posts = cashier("OPEN");
  fireEvent.click(await screen.findByText("Chốt ca / Bàn giao"));
  fireEvent.change(await screen.findByLabelText(/Thực đếm/), { target: { value: "1000" } });
  expect(screen.queryByText(/Kỳ vọng/)).toBeNull();
  fireEvent.click(screen.getByText("Xác nhận chốt ca"));
  await screen.findByText("Cần giải trình");
  expect(screen.getByLabelText(/Thực đếm/)).toHaveValue("1.000");
  fireEvent.change(screen.getByLabelText(/Giải trình/), { target: { value: "Thiếu" } });
  await waitFor(() => expect(screen.getByText("Xác nhận chốt ca")).toBeEnabled());
  fireEvent.click(screen.getByText("Xác nhận chốt ca"));
  fireEvent.click(await screen.findByText(/Biên bản · Quầy/));
  expect(posts[1]).toEqual({ counted: "1000", note: "Thiếu", shiftId: branchB });
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  expect(screen.getByText("Tại bàn 1 · Mang đi 3")).toBeTruthy();
  fireEvent.click(screen.getByText("In biên bản")); expect(print).toHaveBeenCalledOnce(); print.mockRestore();
  expect(screen.getByText("1.050 ₫")).toBeVisible();
  expect(screen.queryByText("Mở ca")).toBeNull();
});
function manage(status: string, actor = branchA) {
  startSession(token({ role: "MANAGER", sub: actor, branch_id: branchA }));
  const posts: Record<string, unknown>[] = [];
  mockInventory(async (url, options) => {
    if (options?.method === "POST") {
      posts.push({ ...bodyOf(options), path: url.split("/").pop() });
      return json({ status: "LOCKED", statement });
    }
    return json([{ ...statement, status, statement: status === "OPEN" ? null : statement }]);
  });
  inventoryView(<BranchShifts disabled={false} />);
  return posts;
}
it("does not offer approval to the person who counted", async () => {
  manage("VARIANCE_REVIEW", otherId); await screen.findByText(/ca cần duyệt/);
  expect(screen.queryByText("Duyệt chênh lệch")).toBeNull();
});
it.each(["OPEN", "VARIANCE_REVIEW"])("requires independent PIN and reason for %s", async status => {
  const posts = manage(status);
  const force = status === "OPEN";
  fireEvent.click(await screen.findByText(force ? "Chốt thay" : "Duyệt chênh lệch"));
  const confirm = screen.getByText("Xác nhận bằng PIN");
  fireEvent.click(confirm); expect(posts).toHaveLength(0);
  if (force) fireEvent.change(screen.getByLabelText(/Thực đếm/), { target: { value: "1000" } });
  fireEvent.change(screen.getByLabelText("Lý do"), { target: { value: "Đã kiểm tra" } });
  fireEvent.change(screen.getByLabelText(/PIN đã đăng ký/), { target: { value: "1234" } });
  fireEvent.click(confirm);
  await screen.findByText(/Quầy 1 · Đã khóa/);
  expect(posts).toEqual([{ shiftId: branchB, reason: "Đã kiểm tra", pin: "1234", path: force ? "force-close" : "approve", ...(force ? { counted: "1000" } : {}) }]);
  expect(screen.queryByLabelText(/PIN đã đăng ký/)).toBeNull();
});
