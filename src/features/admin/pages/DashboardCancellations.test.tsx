import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { startSession, endSession } from "@/shared/auth/session";
import { token, tenantId, branchA, branchB, otherId, receiptId, json, mockInventory, inventoryView } from "@/test/inventory-fixtures";
import { DashboardCancellations } from "./DashboardCancellations";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

// MOCK: journal and order snapshots, including a different line before the cancelled one.
const entry = { eventId: otherId, occurredAt: "2026-12-19T17:00:00Z", actorId: otherId,
  orderId: receiptId, itemId: otherId, reason: "INPUT_ERROR", kitchenAcknowledged: true };
const report = { tenantId, branchId: branchA, fromInclusive: entry.occurredAt,
  toExclusive: "2026-12-20T17:00:00Z", entries: [entry], hasMore: false };
const order = { tenantId, branchId: branchA, orderId: receiptId, version: 2, createdAt: entry.occurredAt,
  status: "CANCELLED", payments: [], paidTotal: 0, finalPayable: 0, balanceDue: 0,
  items: [{ orderItemId: receiptId, quantity: 1, quote: { productName: "Món khác" } },
    { orderItemId: otherId, quantity: 2, quote: { productName: "Cà phê", variantName: "L" } }] };

function renderJournal(data: unknown, snapshot: unknown = order) {
  startSession(token({ role: "OWNER", branch_id: branchA }));
  const requests = mockInventory(async url => {
    if (url.endsWith("/auth/staffs")) return json([{ userId: otherId, tenantId, fullName: "Lan", username: "lan" }]);
    return json(url.includes("/orders/cancellations") ? data : snapshot);
  });
  inventoryView(<DashboardCancellations day="2026-12-20" branch={branchA} />);
  return requests;
}

it("resolves the exact line, actor and reason for the Vietnam business date", async () => {
  const requests = renderJournal(report);
  expect(await screen.findByRole("heading", { name: "Cà phê · L × 2" })).toBeVisible();
  expect(await screen.findByText("Lan")).toBeVisible();
  expect(screen.getByText("Lý do · Nhập sai")).toBeVisible();
  expect(document.body.textContent).not.toContain(receiptId);
  fireEvent.click(screen.getByText(/Xem đơn/));
  expect(screen.getByText("Món khác × 1")).toBeVisible();
  expect(screen.getByText(/Lượt hủy này/)).toBeVisible();
  const url = requests.mock.calls.find(([path]) => path.includes("/orders/cancellations"))![0];
  expect(new URL(url).searchParams.get("from")).toBe("2026-12-19T17:00:00.000Z");
  expect(new URL(url).searchParams.get("to")).toBe("2026-12-20T17:00:00.000Z");
});

it.each([{ ...report, tenantId: branchB }, { ...report, branchId: branchB },
  { ...report, entries: [{ ...entry, occurredAt: report.toExclusive }] }])("rejects a foreign or out-of-day journal", async data => {
  const requests = renderJournal(data);
  expect(await screen.findByText("Thử lại nhật ký")).toBeVisible();
  expect(requests.mock.calls.some(([path]) => path.endsWith(receiptId))).toBe(false);
});

it.each([{ ...order, branchId: branchB }, { ...order, orderId: otherId }])("does not leak a mismatched order", async snapshot => {
  renderJournal(report, snapshot);
  expect(await screen.findByText("Thử lại đơn")).toBeVisible();
  expect(document.body.textContent).not.toContain("Cà phê");
});

it("does not guess a dish for historical entries missing the line", async () => {
  renderJournal({ ...report, entries: [{ ...entry, itemId: null }] });
  expect(await screen.findByText(/Chưa xác định được dòng món/)).toBeVisible();
});

it("pages through five entries at a time", async () => {
  renderJournal({ ...report, entries: Array.from({ length: 6 }, (_, i) => ({
    ...entry, eventId: crypto.randomUUID(), reason: i === 5 ? "OUT_OF_STOCK" : "INPUT_ERROR",
  })) });
  fireEvent.click(await screen.findByText("Trang sau"));
  expect(await screen.findByText("Lý do · Hết món")).toBeVisible();
  fireEvent.click(screen.getByText("Trang trước"));
  expect(screen.getAllByText("Lý do · Nhập sai")).toHaveLength(5);
});
