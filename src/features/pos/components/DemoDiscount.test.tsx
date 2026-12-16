import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { otherId, response, tenantId, token, view } from "@/test/cp4-fixtures";
import { DemoDiscount } from "./DemoDiscount";
import type { Ticket } from "../api/tickets";

const order: Ticket = {
  orderId: otherId, tenantId, branchId: tenantId, tableId: null, shiftId: tenantId,
  orderType: "TAKEAWAY", holdsTable: false, version: 3, status: "PENDING",
  finalPayable: 15000, balanceDue: 15000, paidTotal: 0, items: [], payments: [],
};

afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
});

function open(handler: (url: string, options?: RequestInit) => Promise<Response>, ticket = order) {
  startSession(token({ role: "CASHIER" }));
  const fetch = vi.fn(handler);
  vi.stubGlobal("fetch", fetch);
  view(<DemoDiscount order={ticket} disabled={false} lock={vi.fn()} refresh={vi.fn()} />);
  return fetch;
}

async function fillDiscount() {
  await screen.findByRole("button", { name: "Áp dụng giảm giá" });
  fireEvent.change(screen.getByLabelText("Giá trị giảm"), { target: { value: "5" } });
  fireEvent.change(screen.getByLabelText("Lý do giảm"), { target: { value: "Khuyến mãi" } });
  fireEvent.click(screen.getByRole("button", { name: "Áp dụng giảm giá" }));
}

it("requires server availability and hides the entry after any payment", async () => {
  const fetch = open(async () => response({ available: false }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("button", { name: "Áp dụng giảm giá" })).not.toBeInTheDocument();
  cleanup();
  const lockedFetch = open(async () => response({ available: true }), {
    ...order, payments: [{ paymentId: tenantId, paymentMethod: "CASH", status: "COMPLETED", amount: 1000, transactionReference: undefined }],
  });
  expect(lockedFetch).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Áp dụng giảm giá" })).not.toBeInTheDocument();
});

it("uses the same version, key and discounted request after an unknown outcome", async () => {
  let attempts = 0;
  const fetch = open(async (_url, options) => {
    if (options?.method !== "POST") return response({ available: true });
    if (++attempts === 1) throw new Error("Fixture network failure");
    return response({ order: { orderId: order.orderId } });
  });
  await fillDiscount();
  fireEvent.click(await screen.findByRole("button", { name: "Gửi lại yêu cầu giảm giá" }));
  await screen.findByText("Đã ghi nhận giảm giá.");
  const writes = fetch.mock.calls.filter(([, opts]) => opts?.method === "POST");
  const first = writes[0]?.[1];
  const second = writes[1]?.[1];
  expect(writes).toHaveLength(2);
  expect(new Headers(first?.headers).get("If-Match")).toBe('"3"');
  expect(new Headers(first?.headers).get("Idempotency-Key")).toBeTruthy();
  expect(new Headers(second?.headers).get("Idempotency-Key")).toBe(new Headers(first?.headers).get("Idempotency-Key"));
  expect(second?.body).toBe(first?.body);
});

it("uses the scoped approver list after an authoritative over-cap rejection", async () => {
  const fetch = open(async (url, options) => {
    if (url.endsWith("/discount-approvers")) return response([{ approverId: tenantId, displayName: "Quản lý A" }]);
    if (url.endsWith("/discount-approval")) return response({ order: { orderId: order.orderId } });
    if (options?.method === "POST") return new Response(JSON.stringify({ message: "Denied", errors: { errorCode: "DISCOUNT_APPROVAL_REQUIRED" } }), { status: 403 });
    return response({ available: true });
  });
  await fillDiscount();
  await screen.findByRole("option", { name: "Quản lý A" });
  fireEvent.change(screen.getByLabelText("Người duyệt"), { target: { value: tenantId } });
  fireEvent.change(screen.getByLabelText("PIN phê duyệt"), { target: { value: "1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận phê duyệt" }));
  await screen.findByText("Đã ghi nhận giảm giá.");
  const approval = fetch.mock.calls.find(([url]) => url.endsWith("/discount-approval"));
  expect(JSON.parse(String(approval?.[1]?.body))).toMatchObject({
    approverId: tenantId, pin: "1234", discount: { orderDiscount: { type: "PERCENT", requestedValue: 5, reason: "Khuyến mãi" } },
  });
  expect(screen.queryByLabelText("PIN phê duyệt")).not.toBeInTheDocument();
});

it("informs the cashier of a temporarily locked reviewer and clears the PIN", async () => {
  open(async (url, options) => {
    if (url.endsWith("/discount-approvers")) return response([{ approverId: tenantId, displayName: "Quản lý A" }]);
    if (url.endsWith("/discount-approval")) {
      return new Response(JSON.stringify({ message: "Order request rejected", errors: { errorCode: "DISCOUNT_PIN_LOCKED" } }), { status: 429 });
    }
    if (options?.method === "POST") {
      return new Response(JSON.stringify({ message: "Order request rejected", errors: { errorCode: "DISCOUNT_APPROVAL_REQUIRED" } }), { status: 403 });
    }
    return response({ available: true });
  });
  await fillDiscount();
  await screen.findByRole("option", { name: "Quản lý A" });
  fireEvent.change(screen.getByLabelText("Người duyệt"), { target: { value: tenantId } });
  fireEvent.change(screen.getByLabelText("PIN phê duyệt"), { target: { value: "1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận phê duyệt" }));
  await screen.findByText(/PIN phê duyệt của người này đang bị khóa tạm thời/);
  expect(screen.getByLabelText("PIN phê duyệt")).toHaveValue("");
  expect(screen.getByLabelText("Người duyệt")).toBeEnabled();
});
