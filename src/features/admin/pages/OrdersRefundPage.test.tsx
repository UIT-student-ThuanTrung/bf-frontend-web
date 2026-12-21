import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { OrdersRefundPage } from "./OrdersRefundPage";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, failure, inventoryView, json, mockInventory, receiptId, tenantId, token } from "@/test/inventory-fixtures";

const createdAt = "2026-12-20T09:00:00Z";
const entry = {
  orderId: receiptId, createdAt, status: "PAID", orderType: "TAKEAWAY", queueNo: "021", paidTotal: 75000,
};

afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
});

it("loads the branch history and uses the real order detail when a row is opened", async () => {
  startSession(token({ role: "MANAGER", branch_id: branchA }));
  const fetcher = mockInventory(async (url) => {
    if (new URL(url).pathname === "/api/v1/orders/lookup") {
      return json([entry]);
    }
    return json({
      ...entry, tenantId, branchId: branchA, version: 3, finalPayable: 75000, balanceDue: 0,
      payments: [{ status: "COMPLETED", paymentMethod: "CASH", amount: 75000 }],
    });
  });
  inventoryView(<OrdersRefundPage />);

  expect(await screen.findByText(/Mang đi 021/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Xem đơn" }));
  expect(await screen.findByText("Tiền mặt · 75.000 đ")).toBeInTheDocument();
  expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname === "/api/v1/orders/" + receiptId)).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: "Tra cứu đơn tại chi nhánh" }));
  expect(await screen.findByText(/Mang đi 021/)).toBeVisible();
});

it("shows a retry action when loading fails and rejects results from another branch", async () => {
  startSession(token({ branch_id: branchA }));
  mockInventory()
    .mockResolvedValueOnce(failure("Tạm thời không tải được đơn hàng", 503))
    .mockResolvedValueOnce(json([entry]))
    .mockResolvedValueOnce(json({
      ...entry, tenantId, branchId: branchB, version: 3, finalPayable: 75000, balanceDue: 0, payments: [],
    }));
  inventoryView(<OrdersRefundPage />);

  expect(await screen.findByText("Tạm thời không tải được đơn hàng")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Thử tải lại" }));
  expect(await screen.findByText(/Mang đi 021/)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Xem đơn" }));
  expect(await screen.findByText("Không tìm thấy đơn tại chi nhánh hiện tại.")).toBeVisible();
  expect(screen.queryByText(/Mang đi 021/)).toBeNull();
});
