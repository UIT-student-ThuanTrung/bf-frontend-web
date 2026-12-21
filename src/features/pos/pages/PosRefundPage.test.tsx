import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, inventoryView, json, mockInventory, otherId, receiptId, tenantId, token } from "@/test/inventory-fixtures";
import { PosRefundPage } from "./PosRefundPage";

const paid = {
  orderId: receiptId, tenantId, branchId: branchA,
  version: 4, createdAt: "2026-12-16T00:00:00Z", status: "PAID",
  paidTotal: 100000, finalPayable: 100000, balanceDue: 0,
  payments: [{ amount: 100000, paymentMethod: "CASH", status: "COMPLETED" }],
};

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

function visit(role: "MANAGER" | "CASHIER" | "OWNER") {
  startSession(token({ role, branch_id: branchA }));
  inventoryView(<PosRefundPage />);
}
function findOrder() {
  fireEvent.change(screen.getByLabelText("Mã đơn"), { target: { value: receiptId } });
  fireEvent.click(screen.getByRole("button", { name: "Tìm đơn" }));
}

it("keeps the refund route unavailable to cashiers even when opened directly", () => {
  visit("CASHIER");
  expect(screen.getByRole("alert").textContent).toContain("Cần quyền");
  expect(screen.queryByLabelText("Mã đơn")).toBeNull();
});

it("does not display another branch's order even if returned by the API", async () => {
  mockInventory(async () => json({ ...paid, branchId: branchB }));
  visit("MANAGER");
  findOrder();
  expect((await screen.findByRole("alert")).textContent).toContain("Không tìm thấy đơn tại chi nhánh");
  expect(screen.queryByText(/Đã thu/)).toBeNull();
});

it("shows the original QR payment without enabling the cash refund action", async () => {
  mockInventory(async () => json({ ...paid, payments: [{ ...paid.payments[0], paymentMethod: "VIETQR" }] }));
  visit("MANAGER");
  findOrder();
  await screen.findByText(/VietQR ·/);
  const code = "#" + receiptId.slice(0, 8).toUpperCase();
  expect(screen.getByText("Đơn " + code)).toBeTruthy();
  expect((screen.getByLabelText("Mã đơn") as HTMLInputElement).value).toBe(code);
  expect(screen.queryByRole("button", { name: "Hoàn toàn bộ tiền mặt" })).toBeNull();
});

it("does not enable a refund when the original completed payment does not cover the total", async () => {
  mockInventory(async () => json({ ...paid, payments: [{ ...paid.payments[0], amount: 90000 }] }));
  visit("MANAGER");
  findOrder();
  await screen.findByText(/Tiền mặt ·/);
  expect(screen.queryByRole("button", { name: "Hoàn toàn bộ tiền mặt" })).toBeNull();
});

it("requires the external QR refund reference before enabling confirmation", async () => {
  const request = mockInventory(async () => json({ ...paid, payments: [{ ...paid.payments[0], paymentMethod: "VIETQR" }] }));
  visit("MANAGER");
  findOrder();
  fireEvent.click(await screen.findByRole("button", { name: "Ghi nhận hoàn VietQR" }));
  fireEvent.change(screen.getByLabelText("Lý do hoàn tiền"), { target: { value: "Hoàn đơn khách" } });
  const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Xác nhận đã hoàn qua ngân hàng" });
  expect(confirm.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Mã giao dịch hoàn tiền"), { target: { value: "  " } });
  expect(confirm.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Mã giao dịch hoàn tiền"), { target: { value: "REFUND-DEMO-1" } });
  expect(confirm.disabled).toBe(false);
  expect(request.mock.calls.every(([, options]) => options?.method !== "POST")).toBe(true);
});

it("keeps multiple QR payments read-only", async () => {
  const qr = { ...paid.payments[0], amount: 50000, paymentMethod: "VIETQR" };
  mockInventory(async () => json({ ...paid, payments: [qr, qr] }));
  visit("MANAGER");
  findOrder();
  await screen.findByText(/Chỉ hỗ trợ hoàn/);
  expect(screen.queryByRole("button", { name: /hoàn/i })).toBeNull();
});

it("confirms cash and a single QR separately before sending one refund", async () => {
  mockInventory(async () => json({ ...paid, payments: [
    { ...paid.payments[0], amount: 50000 },
    { ...paid.payments[0], amount: 50000, paymentMethod: "VIETQR" },
  ] }));
  visit("MANAGER");
  findOrder();
  await screen.findByText(/VietQR ·/);
  fireEvent.click(screen.getByRole("button", { name: "Hoàn tiền mặt và VietQR" }));
  screen.getByText(/Trả tiền mặt · 50/);
  screen.getByText(/Đã chuyển trả qua VietQR · 50/);
  fireEvent.change(screen.getByLabelText("Lý do hoàn tiền"), { target: { value: "Hoàn đơn khách" } });
  const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Xác nhận hoàn cả hai khoản" });
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Mã giao dịch hoàn tiền"), { target: { value: "REFUND-DEMO-1" } });
  expect(submit.disabled).toBe(false);
  expect(screen.queryByRole("button", { name: "Hoàn toàn bộ tiền mặt" })).toBeNull();
});

it.each(["Trà", "Cà phê"])("allocates mixed item refund for %s to remaining cash first", async name => {
  mockInventory(async () => json({ ...paid, payments: [
    { ...paid.payments[0], amount: 50000 },
    { ...paid.payments[0], amount: 50000, paymentMethod: "VIETQR" },
  ], items: [otherId, receiptId].map((orderItemId, index) => ({
    orderItemId, quantity: 1, quote: { productName: index ? "Cà phê" : "Trà" },
  })), totals: { groups: [{ lines: [
    { orderItemId: otherId, gross: 30000 }, { orderItemId: receiptId, gross: 70000 },
  ] }] } }));
  visit("MANAGER");
  findOrder();
  fireEvent.click(await screen.findByRole("checkbox", { name: new RegExp(name) }));
  fireEvent.click(screen.getByRole("button", { name: "Hoàn món đã chọn" }));
  if (name === "Trà") {
    expect(screen.queryByLabelText("Mã giao dịch hoàn tiền")).toBeNull();
    screen.getByRole("button", { name: "Xác nhận hoàn tiền" });
  } else {
    screen.getByText(/Trả tiền mặt · 50/);
    screen.getByText(/Đã chuyển trả qua VietQR · 20/);
    screen.getByLabelText("Mã giao dịch hoàn tiền");
  }
});

it.each(["CASH", "VIETQR"])("uses paid gross and locks returned lines for %s", async paymentMethod => {
  mockInventory(async () => json({ ...paid, status: "PARTIALLY_REFUNDED", refundedItemIds: [otherId],
    payments: [{ ...paid.payments[0], paymentMethod }],
    items: [otherId, receiptId].map((orderItemId, index) => ({
      orderItemId, quantity: 1, quote: { productName: index ? "Cà phê" : "Trà" },
    })),
    totals: { groups: [{ lines: [
      { orderItemId: otherId, gross: 30000 }, { orderItemId: receiptId, gross: 70000 },
    ] }] },
  }));
  visit("MANAGER");
  findOrder();
  expect((await screen.findByRole<HTMLInputElement>("checkbox", { name: /Trà/ })).disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: /Cà phê/ }));
  fireEvent.click(screen.getByRole("button", { name: "Hoàn món đã chọn" }));
  expect(screen.getByRole("dialog").textContent).toContain("70.000");
  if (paymentMethod === "VIETQR") screen.getByLabelText("Mã giao dịch hoàn tiền");
});

it("requires an owner PIN on the manager POS after the server cutoff", async () => {
  mockInventory(async (_, options) => options?.method === "POST"
    ? new Response(JSON.stringify({ success: false, message: "Order request rejected",
      errors: { errorCode: "REFUND_PIN_LOCKED" } }), { status: 429, headers: { "Content-Type": "application/json" } })
    : json({ ...paid, refundApprovalRequired: true }));
  visit("MANAGER");
  findOrder();
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn toàn bộ tiền mặt" }));
  fireEvent.change(screen.getByLabelText("Lý do hoàn tiền"), { target: { value: "Sai món" } });
  const submit = screen.getByRole<HTMLButtonElement>("button", { name: "Xác nhận hoàn tiền" });
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("PIN chủ cửa hàng"), { target: { value: "1234" } });
  expect(submit.disabled).toBe(false);
  fireEvent.click(submit);
  await screen.findByText("PIN phê duyệt đã bị khóa trong 5 phút.");
  expect(screen.queryByLabelText("PIN chủ cửa hàng")).toBeNull();
});

it("prevents self-approval on an overdue owner order", async () => {
  mockInventory(async () => json({ ...paid, refundApprovalRequired: true }));
  visit("OWNER");
  findOrder();
  await screen.findByText(/Đã quá hạn hoàn tiền/);
  expect(screen.queryByRole("button", { name: "Hoàn toàn bộ tiền mặt" })).toBeNull();
});

it("reports the Cashflow acknowledgement even while another service is pending", async () => {
  let paidOrder = paid;
  let posted = false;
  mockInventory(async (url, options) => {
    if (options?.method === "POST" && url.endsWith("/refund")) {
      paidOrder = { ...paid, version: 5, status: "REFUNDED" };
      return json({ order: paidOrder, operationId: otherId });
    }
    if (url.endsWith("/operations/" + otherId)) return json({
      orderId: receiptId, operationId: otherId, status: "PENDING",
      deliveries: [
        { target: "TABLE", acknowledged: false, quarantined: false },
        { target: "CASHFLOW", acknowledged: posted, quarantined: false },
      ],
    });
    return json(paidOrder);
  });
  visit("MANAGER");
  findOrder();
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn toàn bộ tiền mặt" }));
  fireEvent.change(screen.getByLabelText("Lý do hoàn tiền"), { target: { value: "Hoàn đơn khách" } });
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận hoàn tiền" }));
  await screen.findByText("Đang chờ sổ quỹ ghi nhận khoản chi.");
  posted = true;
  fireEvent.click(screen.getByRole("button", { name: "Kiểm tra lại sổ quỹ" }));
  await screen.findByText("Đã ghi khoản chi vào sổ quỹ.");
});

it("asks for a selection before opening a short order code", async () => {
  mockInventory(async () => json([paid]));
  visit("MANAGER");
  const prefix = receiptId.slice(0, 8).toUpperCase();
  fireEvent.change(screen.getByLabelText("Mã đơn"), { target: { value: "#" + prefix } });
  fireEvent.click(screen.getByRole("button", { name: "Tìm đơn" }));
  await screen.findByRole("button", { name: "Xem đơn" });
  expect((screen.getByLabelText("Tra cứu đơn") as HTMLInputElement).value).toBe(prefix);
  expect(screen.queryByText(/Đã thu/)).toBeNull();
});
