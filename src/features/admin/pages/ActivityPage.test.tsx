import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { startSession, endSession } from "@/shared/auth/session";
import { token, tenantId, branchA, branchB, otherId, receiptId, json, defaultInventoryResponse, mockInventory as mockApi, inventoryView } from "@/test/inventory-fixtures";
import { activity, activityCsv, downloadActivity } from "./activity";
import { cancellations, cancellationCsv, downloadCancellations } from "./cancellations";
import { ActivityPage } from "./ActivityPage";

afterEach(() => { cleanup(); endSession(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
// MOCK: Inventory activity with an unsolicited field that must never reach the UI or export.
const row = { eventKey: "M-1", actorId: otherId, resourceId: receiptId, action: "WASTE",
  occurredAt: "2026-10-01T09:00:00Z", beforeValue: "8.000", afterValue: "4.000", payload: "private text" };
const response = { tenantId, branchId: branchA, fromInclusive: "2025-12-01T00:00:00Z",
  toExclusive: "2026-12-01T00:00:00Z", entries: [row], hasMore: false };
const login = (role = "OWNER") => startSession(token({ role, branch_id: branchA }));

function mockInventory(handler = defaultInventoryResponse) {
  return mockApi(async (url, options) => {
    if (url.endsWith("/auth/staffs")) {
      return json([
        { userId: otherId, tenantId, fullName: "Nhân viên Lan", username: "lan" },
        { userId: receiptId, tenantId, fullName: "Nhân viên Huy", username: "huy" },
      ]);
    }
    return handler(url, options);
  });
}

it("ignores unrequested fields, shows missing devices and keeps only filtered CSV columns", async () => {
  login();
  const requests = mockInventory(async () => json(response));
  inventoryView(<ActivityPage />);
  fireEvent.click(await screen.findByText(/Xuất hủy · Nhân viên Lan/));
  expect(screen.getByText("Thiết bị · Chưa có dữ liệu")).toBeInTheDocument();
  expect(screen.getByText("Trước · 8.000")).toBeInTheDocument();
  expect(screen.queryByText(/private text/)).toBeNull();
  fireEvent.change(screen.getByLabelText("Thao tác"), { target: { value: "WASTE" } });
  fireEvent.change(screen.getByLabelText("Nhân viên"), { target: { value: otherId } });
  fireEvent.click(screen.getByText("Lọc nhật ký"));
  await screen.findByText(/Xuất hủy · Nhân viên Lan/);
  expect(requests.mock.calls.some(([url]) => url.includes("action=WASTE") && url.includes("actor=" + otherId))).toBe(true);
  const page = await activity({}, 0, new AbortController().signal);
  expect(activityCsv(page.entries)).not.toContain("private text");
  expect(activityCsv(page.entries)).toContain("Xuất hủy");
});

it("displays verified approval device and requester and excludes sensitive fields from CSV", async () => {
  login();
  const approval = { ...row, eventKey: "REFUND_APPROVAL-" + otherId, action: "REFUND_APPROVAL",
    deviceId: branchA, requesterId: receiptId, fingerprint: "sensitive" };
  const requests = mockInventory(async url => json(url.includes("/orders/owner-activity")
    ? { ...response, entries: [approval] } : response));
  inventoryView(<ActivityPage />);
  fireEvent.click(screen.getByText("Hoàn tiền và phê duyệt"));
  fireEvent.click(await screen.findByText(/Duyệt hoàn tiền · Nhân viên/));
  screen.getByRole("button", { name: "Sao chép mã thiết bị" });
  screen.getByText("Người yêu cầu · Nhân viên Huy (huy)");
  const page = await activity({ pos: true, action: "REFUND_APPROVAL" }, 0, new AbortController().signal);
  expect(requests.mock.calls.some(([url]) => url.includes("action=REFUND_APPROVAL"))).toBe(true);
  expect(activityCsv(page.entries)).toContain(branchA);
  expect(activityCsv(page.entries)).not.toMatch(/sensitive|private text/);
});

it.each(["MANAGER", "STOREKEEPER", "CASHIER"])("blocks %s before reading", async role => {
  login(role);
  const requests = mockInventory();
  await expect(activity({}, 0, new AbortController().signal)).rejects.toMatchObject({ status: 403 });
  expect(requests).not.toHaveBeenCalled();
});

it("stops multi-page export on a scope change and rejects unsafe values", async () => {
  login();
  const signal = new AbortController().signal;
  mockInventory(async url => json(url.includes("page=1") ? { ...response, branchId: branchB } : { ...response, hasMore: true }));
  await expect(downloadActivity({}, signal)).rejects.toMatchObject({ status: 403 });
  mockInventory(async () => json({ ...response, entries: [{ ...row, beforeValue: "=1+1" }] }));
  await expect(activity({}, 0, signal)).rejects.toThrow();
});

const cancelled = { eventId: otherId, actorId: otherId, orderId: receiptId, itemId: receiptId,
  reason: "INPUT_ERROR", kitchenAcknowledged: false, occurredAt: row.occurredAt, payload: "private text" };

it("discloses incomplete audit coverage when switching sources", () => {
  login();
  mockInventory(async () => json(response));
  inventoryView(<ActivityPage />);
  expect(screen.getByRole("button", { name: "Hoàn tiền và phê duyệt" })).toBeVisible();
  const notice = "Nhật ký chưa có lịch sử đổi PIN. Một số thao tác chưa có thông tin thiết bị.";
  expect(screen.getByText(notice)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Hủy món" }));
  expect(screen.getByText(notice)).toBeVisible();
});

it("shows only allowed cancellation details and filters the report by reason", async () => {
  login();
  const requests = mockInventory(async url => json(url.includes("/orders/cancellations")
    ? { ...response, entries: [cancelled] } : response));
  inventoryView(<ActivityPage />);
  fireEvent.click(screen.getByText("Hủy món"));
  fireEvent.click(await screen.findByText(/Nhập sai · Nhân viên/));
  expect(screen.getByText("Chưa xác nhận tiếp nhận")).toBeInTheDocument();
  expect(screen.queryByText(/private text/)).toBeNull();
  fireEvent.change(screen.getByLabelText("Lý do"), { target: { value: "INPUT_ERROR" } });
  fireEvent.click(screen.getByText("Lọc hủy món"));
  await screen.findByText(/Nhập sai · Nhân viên/);
  expect(requests.mock.calls.some(([url]) => url.includes("reason=INPUT_ERROR"))).toBe(true);
});

it("hides missing legacy values and blocks cross-branch report data", async () => {
  login();
  const signal = new AbortController().signal;
  mockInventory(async () => json({ ...response, entries: [{ ...cancelled, itemId: null, reason: null }] }));
  const csv = cancellationCsv((await cancellations({}, 0, signal)).entries);
  expect(csv).toContain("Chưa có dữ liệu");
  expect(csv).not.toContain("private text");
  mockInventory(async () => json({ ...response, branchId: branchB, entries: [cancelled] }));
  await expect(cancellations({}, 0, signal)).rejects.toThrow(/phạm vi/);
});

it("rejects duplicate cancellation events during a paginated export", async () => {
  login();
  mockInventory(async () => json({ ...response, entries: [cancelled], hasMore: true }));
  await expect(downloadCancellations({}, new AbortController().signal)).rejects.toThrow(/thay đổi/);
});

it.each([false, true])("keeps the displayed audit range when paging and exporting (cancellations=%s)", async order => {
  login();
  const requests = mockInventory(async url => {
    const page = new URL(url, "http://localhost").searchParams.get("page");
    return json({ ...response, entries: [order ? cancelled : row], hasMore: page === "0" });
  });
  inventoryView(<ActivityPage />);
  if (order) fireEvent.click(screen.getByText("Hủy món"));
  fireEvent.click(await screen.findByRole("button", { name: "Trang sau" }));
  await screen.findByText("Trang 2");
  const range = (url: string) => new URL(url, "http://localhost").searchParams;
  const pagination = requests.mock.calls.filter(([url]) => range(url).get("page") === "1").at(-1);
  expect(pagination && range(pagination[0]).get("from")).toBe(response.fromInclusive);
  expect(pagination && range(pagination[0]).get("to")).toBe(response.toExclusive);

  fireEvent.click(screen.getByRole("button", { name: /Xuất CSV/ }));
  await waitFor(() => {
    const exportStart = requests.mock.calls.filter(([url]) => range(url).get("page") === "0").at(-1);
    expect(exportStart && range(exportStart[0]).get("from")).toBe(response.fromInclusive);
    expect(exportStart && range(exportStart[0]).get("to")).toBe(response.toExclusive);
  });
  await screen.findByText(/Dữ liệu đã thay đổi/);
});

it.each([
  { cancellation: false, endpoint: "/inventory/owner-activity", submit: "Lọc nhật ký" },
  { cancellation: true, endpoint: "/orders/cancellations", submit: "Lọc hủy món" },
])("uses Vietnam time for the $endpoint filter and display", async ({ cancellation, endpoint, submit }) => {
  login();
  const requests = mockInventory(async url => json(url.includes("/orders/cancellations")
    ? { ...response, entries: [cancelled] } : response));
  inventoryView(<ActivityPage />);
  if (cancellation) fireEvent.click(screen.getByText("Hủy món"));
  await screen.findByText(/16:00:00 · .* · Nhân viên Lan/);

  fireEvent.change(screen.getByLabelText(/Từ lúc/), { target: { value: "2026-10-01T00:15" } });
  fireEvent.change(screen.getByLabelText(/Đến trước/), { target: { value: "2026-10-01T16:15" } });
  fireEvent.click(screen.getByText(submit));

  await waitFor(() => expect(requests.mock.calls.some(([url]) => {
    if (!url.includes(endpoint)) return false;
    const params = new URL(url, "http://localhost").searchParams;
    return params.get("from") === "2026-09-30T17:15:00.000Z" && params.get("to") === "2026-10-01T09:15:00.000Z";
  })).toBe(true));
  expect(await screen.findByText(/01\/10\/2026 16:00:00/)).toBeInTheDocument();
});

it("keeps owner identity history scoped and excludes unsolicited secrets", async () => {
  login();
  const change = { ...row, eventKey: "R-22", action: "ROLE_CHANGE", beforeValue: "MANAGER/EDIT_MENU/true",
    afterValue: "MANAGER/EDIT_MENU/false", pinHash: "sensitive" };
  mockInventory(async url => json(url.includes("/auth/owner-activity")
    ? { ...response, entries: [change] } : response));
  inventoryView(<ActivityPage />);
  fireEvent.click(screen.getByText("Tài khoản và thiết bị"));
  fireEvent.click(await screen.findByText(/Đổi quyền · Nhân viên/));
  const result = await activity({ auth: true }, 0, new AbortController().signal);
  expect(activityCsv(result.entries)).toContain("MANAGER/EDIT_MENU/false");
  expect(activityCsv(result.entries)).not.toContain("sensitive");
  await expect(activity({ auth: true, actor: branchB }, 0, new AbortController().signal))
    .rejects.toThrow("Sai phạm vi");
});

it("keeps old and new variant prices in the owner export", async () => {
  login();
  const price = { ...row, eventKey: "P-8", action: "VARIANT_PRICE", beforeValue: "25000", afterValue: "27000" };
  mockInventory(async url => json(url.includes("/products/owner-activity")
    ? { ...response, entries: [price] } : response));
  inventoryView(<ActivityPage />);
  fireEvent.click(screen.getByText("Giá bán"));
  fireEvent.click(await screen.findByText(/Sửa giá biến thể · Nhân viên/));
  const result = await activity({ prices: true }, 0, new AbortController().signal);
  expect(activityCsv(result.entries)).toContain('"25000","27000"');
});

it.each([branchA, branchB])("tra tên món đã hủy khi mở chi tiết, kiểm tra phạm vi %s", async branchId => {
  login();
  const calls = mockInventory(async url => {
    if (url.endsWith("/orders/" + receiptId)) return json({
      orderId: receiptId, tenantId, branchId, version: 1, createdAt: row.occurredAt, status: "CANCELLED",
      items: [{ orderItemId: cancelled.itemId, quantity: 1, quote: { productName: "Trà sen" } }],
      paidTotal: 0, finalPayable: 0, balanceDue: 0, payments: [],
    });
    return json(url.includes("/orders/cancellations") ? { ...response, entries: [cancelled] } : response);
  });
  inventoryView(<ActivityPage />);
  fireEvent.click(screen.getByText("Hủy món"));
  const event = await screen.findByText(/Nhập sai · Nhân viên/);
  expect(calls.mock.calls.some(([url]) => url.endsWith("/orders/" + receiptId))).toBe(false);
  fireEvent.click(event);
  if (branchId === branchA) expect(await screen.findByText("Món · Trà sen")).toBeVisible();
  else {
    await screen.findByText(/Không tra được tên món/);
    expect(screen.queryByText(/Trà sen/)).toBeNull();
  }
});
