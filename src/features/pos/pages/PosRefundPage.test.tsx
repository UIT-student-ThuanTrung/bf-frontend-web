import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, inventoryView, json, mockInventory, receiptId, tenantId, token } from "@/test/inventory-fixtures";
import { PosRefundPage } from "./PosRefundPage";

const paid = {
  orderId: receiptId, tenantId, branchId: branchA,
  version: 4, createdAt: "2026-12-16T00:00:00Z", status: "PAID",
  paidTotal: 100000, finalPayable: 100000, balanceDue: 0,
  payments: [{ amount: 100000, paymentMethod: "CASH", status: "COMPLETED" }],
};

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

function visit(role: "MANAGER" | "CASHIER") {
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
  await screen.findByText(/VietQR/);
  expect(screen.queryByRole("button", { name: "Hoàn toàn bộ tiền mặt" })).toBeNull();
});

it("does not enable a refund when the original completed payment does not cover the total", async () => {
  mockInventory(async () => json({ ...paid, payments: [{ ...paid.payments[0], amount: 90000 }] }));
  visit("MANAGER");
  findOrder();
  await screen.findByText(/Tiền mặt ·/);
  expect(screen.queryByRole("button", { name: "Hoàn toàn bộ tiền mặt" })).toBeNull();
});
