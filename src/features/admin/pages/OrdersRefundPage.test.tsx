import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { OrdersRefundPage } from "./OrdersRefundPage";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, defaultInventoryResponse, failure, inventoryView, json, mockInventory, receiptId, tenantId, token } from "@/test/inventory-fixtures";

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
  let attempt = 0;
  mockInventory(async (url, init) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/orders/lookup") return attempt++ ? json([entry]) : failure("Tạm thời không tải được đơn hàng", 503);
    if (path === "/api/v1/orders/" + receiptId) return json({
      ...entry, tenantId, branchId: branchB, version: 3, finalPayable: 75000, balanceDue: 0, payments: [],
    });
    return defaultInventoryResponse(url, init);
  });
  inventoryView(<OrdersRefundPage />);

  expect(await screen.findByText("Tạm thời không tải được đơn hàng")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Thử tải lại" }));
  expect(await screen.findByText(/Mang đi 021/)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Xem đơn" }));
  expect(await screen.findByText("Không tìm thấy đơn tại chi nhánh hiện tại.")).toBeVisible();
  expect(within(screen.getByRole("dialog")).queryByText(/Mang đi 021/)).toBeNull();
  expect(screen.queryByText(/75.000/)).toBeNull();
});

it("sends owner filters before paging and shows unpaid items independently of refunds", async () => {
  startSession(token({ branch_id: branchA }));
  const requests: URLSearchParams[] = [];
  const draft = { ...entry, status: "DRAFT", itemTotal: 64000, createdBy: branchA };
  mockInventory(async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === "/api/v1/orders/lookup") {
      requests.push(searchParams);
      return json([draft]);
    }
    if (pathname === "/api/v1/orders/" + receiptId) return json({
      ...draft, tenantId, branchId: branchA, finalPayable: 64000, paidTotal: 0, balanceDue: 64000,
      payments: [], batches: [], items: [{ orderItemId: receiptId, status: "DRAFT", quantity: 2, createdAt,
        quote: { productName: "Bánh flan", variantName: "M", unitPriceSnapshot: 32000, options: [] } }],
    });
    return defaultInventoryResponse(url, init);
  });
  inventoryView(<OrdersRefundPage />);
  await userEvent.selectOptions(screen.getByLabelText(/^Trạng thái/), "DRAFT");
  await userEvent.click(screen.getByRole("button", { name: "Tra cứu" }));
  expect(requests.at(-1)?.get("management")).toBe("true");
  expect(requests.at(-1)?.get("status")).toBe("DRAFT");
  await userEvent.click(await screen.findByRole("button", { name: "Xem đơn" }));
  expect(await screen.findByText("Bánh flan · M")).toBeVisible();
  expect(screen.getByText(/Còn phải thu 64.000/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Hoàn tiền" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Đóng" }));
  expect(screen.getByLabelText(/^Trạng thái/)).toHaveValue("DRAFT");
});

it("keeps collection, kitchen, cancellation and refund events distinct and opens no financial action on read", async () => {
  startSession(token({ branch_id: branchA }));
  const writes: string[] = [];
  mockInventory(async (url, init) => {
    if (init?.method && init.method !== "GET") writes.push(url);
    const path = new URL(url).pathname;
    if (path === "/api/v1/orders/lookup") return json([{ ...entry, status: "PARTIALLY_REFUNDED",
      cancellations: [{ occurredAt: createdAt, orderItemId: branchB, reason: "INPUT_ERROR" }],
      refunds: [{ refundedAt: "2026-12-20T09:15:00Z", amount: 15000, paymentMethod: "CASH", reason: "Khách trả món" }],
    }]);
    if (path === "/api/v1/orders/" + receiptId) return json({
      ...entry, status: "PARTIALLY_REFUNDED", tenantId, branchId: branchA, finalPayable: 75000, balanceDue: 0,
      payments: [{ status: "COMPLETED", amount: 75000, paymentMethod: "CASH", paidAt: "2026-12-20T09:10:00Z" }],
      batches: [{ batchId: receiptId, committedAt: createdAt, parts: [{ ticketId: branchA, orderItemId: receiptId, quantity: 1 }] }],
      items: [{ orderItemId: receiptId, status: "QUEUED", quantity: 1, createdAt,
        quote: { productName: "Latte", variantName: "L", unitPriceSnapshot: 70000, options: [{ optionName: "Kem", priceDeltaSnapshot: 5000 }] } }],
    });
    if (path.endsWith("/tickets")) return json([{ id: branchA, batchId: receiptId, tenantId, branchId: branchA,
      orderId: receiptId, items: [{ orderItemId: receiptId, ticketId: branchA, status: "SERVED", servedAt: "2026-12-20T09:05:00Z" }] }]);
    return defaultInventoryResponse(url, init);
  });
  inventoryView(<OrdersRefundPage />);
  await userEvent.click(await screen.findByRole("button", { name: "Xem đơn" }));
  expect(await screen.findByText(/Đã phục vụ · 1 × Latte/)).toBeVisible();
  expect(screen.getByText(/Nhập sai/)).toBeVisible();
  expect(screen.getByText(/Thu 75.000/)).toBeVisible();
  expect(screen.getByText(/Khách trả món/)).toBeVisible();
  expect(screen.getByText(/Đã hoàn 15.000/)).toBeVisible();
  expect(screen.queryByText(/Hoàn toàn bộ tiền mặt/)).toBeNull();
  expect(writes).toEqual([]);
});

it("shows draft discard separately from kitchen cancellations and never guesses the actor", async () => {
  startSession(token({ branch_id: branchA }));
  const cancelled = { ...entry, status: "CANCELLED", createdBy: branchA,
    draftDiscard: { occurredAt: createdAt, reason: "Tạo trùng đơn" } };
  mockInventory(async (url, init) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/orders/lookup") return json([cancelled]);
    if (path === "/api/v1/orders/" + receiptId) return json({
      ...cancelled, tenantId, branchId: branchA, finalPayable: 0, paidTotal: 0, balanceDue: 0,
      payments: [], batches: [], items: [],
    });
    return defaultInventoryResponse(url, init);
  });
  inventoryView(<OrdersRefundPage />);
  await userEvent.click(await screen.findByRole("button", { name: "Xem đơn" }));
  expect(await screen.findByText("Người hủy · Chưa ghi nhận")).toBeVisible();
  expect(screen.getByText("Tạo trùng đơn")).toBeVisible();
  expect(screen.getByText("Bỏ đơn nháp · Tạo trùng đơn")).toBeVisible();
});
