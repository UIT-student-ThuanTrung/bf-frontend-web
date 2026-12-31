import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, branchB, failure, ingredientId, inventoryView, json, mockInventory, otherId, receiptId, tenantId, token } from "@/test/inventory-fixtures";
import { TablesPage } from "../pages/TablesPage";

const realtime = vi.hoisted(() => ({
  connect: vi.fn<(options: import("@/shared/realtime/stomp-client").StompConnectionOptions) => void>(), subscribe: vi.fn(), deactivate: vi.fn(),
}));
vi.mock("@/shared/realtime/stomp-client", () => ({
  createStompClient: (options: import("@/shared/realtime/stomp-client").StompConnectionOptions) => {
    realtime.connect(options);
    return { activate: vi.fn(), deactivate: realtime.deactivate, subscribe: realtime.subscribe };
  },
}));

// MOCK: canonical table, Auth, Cashflow and Order responses, no bank interaction.
function setup(mode = "cash") {
  startSession(token({ role: mode === "waiter" ? "WAITER" : mode.startsWith("manager") ? "MANAGER" : "CASHIER", branch_id: branchA, sub: otherId }));
  const pos = { deviceId: receiptId, label: "Quầy A", tenantId, branchId: branchA, deviceType: "POS", status: "ACTIVE" };
  const table = { id: ingredientId, tableName: "Bàn A", areaName: "Sảnh", tenantId, branchId: branchA,
    capacity: 4, status: mode === "noDrawer" ? "BILLING" : "OCCUPIED", currentOrderId: branchB,
    currentOrderCode: "BAN-A-01", currentAmount: mode === "zeroAmount" ? 0 : 15000 };
  const free = { ...table, id: receiptId, tableName: "Bàn B", currentOrderId: null, status: "AVAILABLE" };
  const busy = { ...table, id: otherId, tableName: "Bàn C", currentOrderId: receiptId };
  const rows = [{ orderItemId: otherId, quantity: 1, status: mode === "discard" || mode === "bank" || mode === "paidQueue" ? "DRAFT" : "QUEUED", quote: { productName: "Cà phê", variantId: receiptId, options: [], unitPriceSnapshot: 12500 } }];
  if (mode === "transfer") rows.push({ ...rows[0], orderItemId: branchA, quote: { ...rows[0].quote, productName: "Trà" } });
  let takeawayId = branchB;
  let contact: Record<string, unknown> | null = null;
  let version = 3;
  let people = 0;
  const payments: Record<string, unknown>[] = [];
  const ticket = () => {
    const paid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    return { orderId: takeawayId, branchId: branchA, tenantId,
      ...(mode.endsWith("Queue") ? { tableId: null, queueNo: "006", holdsTable: false, orderType: "TAKEAWAY" } : { tableId: ingredientId, holdsTable: true }), shiftId: mode === "foreign" ? branchA : receiptId,
      version: version + payments.length, status: paid === 12500 ? "PAID" : mode === "discard" ? "DRAFT" : "PENDING", finalPayable: 12500, balanceDue: 12500 - paid, paidTotal: paid, payments, items: rows };
  };
  const writes: { body: Record<string, unknown>; key: string | null; version: string | null }[] = [];
  let credited = false;
  const qr = { orderId: branchB, reference: "QA1", status: "PENDING", amount: 12500, expiresAt: new Date(Date.now() + 60000).toISOString(), qrCode: "test-only" };
  const fetcher = mockInventory(async (url, opts) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/staffs/current-branch")) return json({
      branchId: mode === "wrongBranch" ? branchB : branchA, name: "Mộc Coffee", vietQrReady: mode !== "noQr",
      address: "Đường A", phone: "123",
    });
    if (mode === "sentChange") {
      if (path.endsWith("/preparation")) return json([{ partId: ingredientId, state: "DONE" }]);
      if (path.endsWith("/discount-approvers")) return json([{ approverId: receiptId, displayName: "Quản lý QA" }]);
      if (path.endsWith("/items/" + otherId + "/cancel")) {
        const headers = new Headers(opts?.headers);
        writes.push({ body: bodyOf(opts), key: headers.get("Idempotency-Key"), version: headers.get("If-Match") });
        return json({ operationId: otherId, order: ticket() });
      }
      if (path.endsWith("/operations/" + otherId)) return json({
        operationId: otherId, orderId: branchB, status: "ATTENTION_REQUIRED",
        deliveries: [{ errorCode: "PREPARATION_CHANGED" }],
      });
    }
    if (path.endsWith("/overview")) return json({ tenantId, branchId: mode === "branch" ? branchB : branchA, areas: [{ id: otherId, areaName: "Sảnh", branchId: branchA, tenantId, tables: mode === "transfer" ? [table, free, busy] : [table] }] });
    if (path.endsWith("/current")) return json({ tenantId, branchId: branchA, actorId: otherId, device: mode === "noDrawer" ? null : pos });
    if (path.endsWith("/pos-devices")) return json([pos, { ...pos, deviceId: branchB, status: mode === "managerActive" ? "ACTIVE" : "REVOKED" }]);
    if (path.endsWith("/order-counters")) return json([{ shiftId: receiptId, label: "Quầy A" }]);
    if (path.endsWith("/branch-shifts")) return json([{ shiftId: receiptId, label: "Quầy cũ", openedBy: otherId,
      deviceId: branchB, openedAt: new Date().toISOString(), status: "OPEN" }]);
    if (mode.startsWith("manager") && path.endsWith("/vietqr/QA1")) return json({ ...qr, status: "REVIEW" });
    if (path.endsWith("/QA1/receipts")) return json([{ transactionId: "T1", status: "REVIEW_COUNTER_REVOKED", amount: mode === "managerMismatch" ? 10 : 12500 }]);
    if (path.endsWith("/QA1/reconcile")) {
      payments.push({ paymentId: crypto.randomUUID(), status: "COMPLETED", amount: 12500, paymentMethod: "VIETQR" });
      return json([]);
    }
    if (path.endsWith("/counter")) return json({ deviceId: receiptId, configured: true, status: mode === "closed" ? "IDLE" : "OPEN", shiftId: receiptId });
    if (mode === "photos" && path.endsWith("/products")) return json([{
      id: otherId, tenantId, productName: "Trà sữa", isAvailable: true, isTopping: false, status: "ACTIVE",
      imageUrl: "/menu-cafe.jpg#milk-tea", categoryId: ingredientId, categoryName: "Đồ uống",
      variants: [{ id: branchB, sizeName: "M", isActive: true, basePrice: 31000 },
        { id: receiptId, sizeName: "L", isActive: true, basePrice: 39000 }],
    }]);
    if (mode === "photos" && path.endsWith("/pos-options")) return json({ tenantId, branchId: branchA,
      productId: otherId, available: true, groups: [{ id: receiptId, name: "Topping", required: true,
        minSelect: 1, maxSelect: 1, items: [{ id: ingredientId, name: "Trân châu", priceDelta: 5000, topping: true }] }] });
    if (path.endsWith("/products")) return json([]);
    if (path.endsWith("/contact/window")) return mode === "offQueue" ? failure("Disabled", 409) : json({ retentionDays: 3, version });
    if (path.endsWith("/contact")) {
      if (opts?.method === "PUT" || opts?.method === "DELETE") {
        const headers = new Headers(opts.headers);
        if (headers.get("If-Match") !== '"' + version + '"') return failure("Stale", 412);
        contact = opts.method === "DELETE" ? null : bodyOf(opts);
        version++;
        return new Response(null, { status: 204 });
      }
      return contact ? json({ ...contact, contactRetentionDays: 3 }) : failure("Empty", 404);
    }
    if (mode === "paidQueue" && path.endsWith("/send-to-kitchen")) {
      const headers = new Headers(opts?.headers);
      writes.push({ body: bodyOf(opts), key: headers.get("Idempotency-Key"), version: headers.get("If-Match") });
      rows[0].status = "QUEUED";
      return json({ operationId: otherId, order: ticket() }, 202);
    }
    if (path.endsWith("/tickets")) return json([]);
    if (path.endsWith("/takeaway-queue")) return json(mode === "newQueue" ? [] : [{ orderId: branchB, queueNo: "006" }]);
    if (path.endsWith("/orders") && mode === "newQueue") {
      const body = bodyOf(opts);
      takeawayId = String(body.orderId);
      writes.push({ body, key: new Headers(opts?.headers).get("Idempotency-Key"), version: null });
      if (writes.length === 1) return failure("Thử lại", 503);
      return json({ order: ticket() });
    }
    if (path.endsWith("/orders/" + takeawayId)) return json(ticket());
    if (mode === "transfer" && /\/(merge|move-table|move-items|split)$/.test(path)) {
      const headers = new Headers(opts?.headers);
      const body = bodyOf(opts);
      writes.push({ body, key: headers.get("Idempotency-Key"), version: headers.get("If-Match") });
      const result = ticket();
      if (path.endsWith("/merge")) return json({ order: { ...result, tableId: otherId, orderId: receiptId } });
      if (path.endsWith("/move-table")) return json({ order: { ...result, tableId: receiptId } });
      return json({ order: { ...result, items: [rows[1]] } });
    }
    if (path.endsWith("/equal-bills")) {
      if (opts?.method === "POST") {
        const headers = new Headers(opts.headers);
        const body = bodyOf(opts);
        writes.push({ body, key: headers.get("Idempotency-Key"), version: headers.get("If-Match") });
        people = Number(body.people);
        version++;
        return json({ order: ticket() });
      }
      const paid: Record<string, number> = {};
      for (const p of payments) {
        if (p.billNumber) paid[String(p.billNumber)] = (paid[String(p.billNumber)] ?? 0) + Number(p.amount);
      }
      return json({ people, version: ticket().version, total: mode === "badBills" ? 12000 : 12500, paid });
    }
    if (path.endsWith("/release-table")) {
      const headers = new Headers(opts?.headers);
      writes.push({ body: {}, key: headers.get("Idempotency-Key"), version: headers.get("If-Match") });
      return json({ order: { ...ticket(), holdsTable: false } });
    }
    if (path.endsWith("/pay")) {
      const headers = new Headers(opts?.headers);
      const body = bodyOf(opts);
      writes.push({ body, key: headers.get("Idempotency-Key"), version: headers.get("If-Match") });
      if (mode === "lost" && writes.length === 1) return failure("Thử lại", 503);
      payments.push({ paymentId: crypto.randomUUID(), status: "COMPLETED", ...body });
      return json({ operationId: otherId, order: ticket() });
    }
    if (path.endsWith("/discard")) {
      const headers = new Headers(opts?.headers);
      writes.push({ body: bodyOf(opts), key: headers.get("Idempotency-Key"), version: headers.get("If-Match") });
      return json({ order: { ...ticket(), status: "CANCELLED", version: 4, holdsTable: false } });
    }
    if (mode === "bank" && path.endsWith("/vietqr")) return json(qr);
    if (path.endsWith("/vietqr/QA1")) return json(credited ? { ...qr, qrCode: null, status: "PAID" } : qr);
    if (path.endsWith("/vietqr")) return failure("Ngân hàng chưa phản hồi", 503);
    if (path.endsWith("/print/receipt")) {
      if (!bodyOf(opts).reprint) return failure("Lỗi máy in", 503);
      return json({ orderId: branchB, isReprint: true, printContent: "BẢN IN LẠI", printJobId: receiptId });
    }
    return failure("Không có", 404);
  });
  inventoryView(<TablesPage />);
  return { writes, fetcher, credit: () => {
    credited = true;
    payments.push({ paymentId: crypto.randomUUID(), status: "COMPLETED", amount: 12500, paymentMethod: "VIETQR" });
  } };
}
afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
it("releases only a fully paid table after explicit confirmation using the paid version", async () => {
  const { writes } = setup();
  await open(); await screen.findByLabelText(/Khách đưa/);
  expect(screen.queryByText("Trả bàn")).toBeNull();
  fill(/Khách đưa/, "20000");
  await click("Kiểm tra khoản thu"); await click("Xác nhận thu");
  await click("Trả bàn"); await click("Giữ bàn");
  expect(writes).toHaveLength(1);
  await click("Trả bàn"); await click("Xác nhận trả bàn");
  await waitFor(() => expect(screen.queryByText("Đã thanh toán đủ")).toBeNull());
  expect(writes).toHaveLength(2);
  expect(writes[1].version).toBe('"4"');
  expect(writes[1].key).toBeTruthy();
  expect(writes[1].key).not.toBe(writes[0].key);
});

async function open() {
  fireEvent.click(await screen.findByText("Thanh Toán"));
}
async function click(label: string) {
  await waitFor(() => expect(screen.getByText(label)).toBeEnabled());
  fireEvent.click(screen.getByText(label));
}
function fill(label: RegExp, value: string) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
it("uses the table's current order and server totals, splits card and wallet with references, prints again without collecting twice", async () => {
  const { writes, fetcher } = setup();
  await open();
  await click("Thẻ POS");
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("/orders/" + branchB))).toBe(true);
  expect(screen.getByLabelText(/Số tiền thu/)).toHaveValue("12500");
  fill(/Số tiền thu/, "5000");
  await click("Kiểm tra khoản thu"); expect(screen.queryByText("Xác nhận thu")).toBeNull();
  fill(/Mã giao dịch/, "T-1");
  await click("Kiểm tra khoản thu"); await click("Xác nhận thu");
  await screen.findByText("Còn lại 7.500 đ");
  expect(screen.queryByText("Đã thanh toán đủ")).toBeNull();
  expect(writes[0]).toMatchObject({ version: '"3"', body: { amount: 5000, paymentMethod: "CARD", transactionReference: "T-1" } });
  await click("Ví điện tử");
  fill(/Mã giao dịch/, "W-2");
  await click("Kiểm tra khoản thu"); await click("Xác nhận thu");
  await screen.findByText("Đã thanh toán đủ");
  expect(writes[1]).toMatchObject({ version: '"4"', body: { amount: 7500, paymentMethod: "OTHER", transactionReference: "W-2" } });
  await click("In biên nhận"); await screen.findByText(/Chưa xác nhận in/);
  const printed = fetcher.mock.calls.find(([url]) => url.endsWith("/print/receipt"));
  expect(bodyOf(printed![1])).toMatchObject({
    tableName: "Bàn A", storeName: expect.stringContaining("Mộc Coffee"), storeAddress: "Đường A", storePhone: "123",
  });
  await click("In lại biên nhận"); await screen.findByText("BẢN IN LẠI");
  expect(writes).toHaveLength(2);
});
it("blocks short tender, calculates change and replays the same key and exact applied amount", async () => {
  const { writes } = setup("lost");
  await open(); await screen.findByLabelText(/Khách đưa/);
  fill(/Khách đưa/, "12000"); expect(screen.getByText("Kiểm tra khoản thu")).toBeDisabled();
  fill(/Khách đưa/, "20000"); expect(screen.getByText("Tiền thối 7.500 đ")).toBeVisible();
  await click("Kiểm tra khoản thu"); await click("Xác nhận thu");
  await click("Gửi lại đúng yêu cầu");
  await screen.findByText("Đã thanh toán đủ");
  expect(writes[0].key).toBeTruthy(); expect(writes[0]).toEqual(writes[1]);
  expect(writes[0].body).toEqual({ paymentMethod: "CASH", amount: 12500 });
});
it("never fabricates a QR code or payment on an unavailable provider", async () => {
  const { writes } = setup(); await open(); await click("VietQR"); await click("Tạo mã cho 12.500 đ");
  await screen.findByText(/Ngân hàng chưa phản hồi/);
  expect(screen.queryByRole("img")).toBeNull(); expect(writes).toHaveLength(0);
});
it("keeps a zero-total table inspectable without offering quick checkout", async () => {
  setup("zeroAmount");
  fireEvent.click(await screen.findByText("Bàn A"));
  expect(screen.queryByRole("button", { name: "Thanh Toán" })).toBeNull();
  expect(await screen.findByRole("dialog", { name: "Bàn A · Sảnh" })).toBeVisible();
});

it("shows the current bill without a register and guides the cashier to shift setup", async () => {
  setup("noDrawer");
  fireEvent.click(await screen.findByRole("button", { name: "Thanh Toán" }));
  expect(await screen.findByText(/1 × Cà phê/)).toBeVisible();
  expect(screen.getByText(/Còn phải thu 12.500 đ/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Chọn quầy hoặc mở ca" })).toHaveAttribute("href", "/pos/shift");
  expect(screen.queryByRole("region", { name: "Thanh toán đơn" })).toBeNull();
});

it("focuses the payment section from the table shortcut after register and shift are verified", async () => {
  setup();
  fireEvent.click(await screen.findByRole("button", { name: "Thanh Toán" }));
  expect(await screen.findByRole("region", { name: "Thanh toán đơn" })).toHaveFocus();
});

it.each([["closed",/Cần ca đang mở/],["foreign",/Đơn không thuộc bàn/]] as const)("blocks checkout with %s shift", async (mode, error) => {
  setup(mode); await open(); await screen.findByText(error);
  expect(screen.queryByLabelText(/Khách đưa/)).toBeNull();
});
it("rejects foreign table data", async () => {
  setup("branch"); await screen.findByText(/Sơ đồ bàn không khớp/); expect(screen.queryByText("Thanh Toán")).toBeNull();
});
it("never offers a waiter quick payment", async () => {
  setup("waiter"); await screen.findByText("Bàn A"); expect(screen.queryByText("Thanh Toán")).toBeNull();
});

it("waits for VietQR credit and reloads the ticket without manual payment", async () => {
  const { fetcher, writes, credit } = setup("bank");
  await open(); await click("VietQR"); await click("Tạo mã cho 12.500 đ");
  await screen.findByText("Đang chờ báo có");
  const call = fetcher.mock.calls.find(([url]) => url.endsWith("/vietqr"));
  expect(call?.[1]?.body).toBeUndefined();
  expect(new Headers(call?.[1]?.headers).get("Idempotency-Key")).toBeTruthy();
  expect(screen.queryByText("Đã thanh toán đủ")).toBeNull();
  expect(screen.queryByText(/Gửi bếp/)).toBeNull();
  credit(); await click("Kiểm tra báo có");
  await screen.findByText("Gửi bếp · 1 dòng nháp");
  await screen.findByText("Đã thanh toán đủ");
  expect(writes).toHaveLength(0);
});
it("opens an available table on the verified shift, adds the selected variant and submits draft IDs exactly once", async () => {
  startSession(token({ role: "CASHIER", branch_id: branchA, sub: otherId }));
  const pos = { deviceId: receiptId, label: "Quầy A", tenantId, branchId: branchA, deviceType: "POS", status: "ACTIVE" };
  const table = { id: ingredientId, tableName: "Bàn A", areaName: "Sảnh", tenantId, branchId: branchA, capacity: 4, status: "AVAILABLE" };
  let version = 0;
  let orderId = "";
  const posted: Record<string, unknown>[] = [];
  const order = () => ({ orderId, tenantId, branchId: branchA, tableId: table.id, shiftId: receiptId, holdsTable: true,
    status: version > 1 ? "PENDING" : "DRAFT", payments: [], version, finalPayable: version ? 10000 : 0, paidTotal: 0, balanceDue: version ? 10000 : 0,
    items: version ? [{ orderItemId: otherId, quantity: 1, status: version === 1 ? "DRAFT" : "QUEUED",
      quote: { variantId: branchB, productName: "Trà", unitPriceSnapshot: 10000, options: [] } }] : [] });
  mockInventory(async (url, opts) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/overview")) return json({ tenantId, branchId: branchA, areas: [{ id: otherId, areaName: "Sảnh", branchId: branchA, tenantId, tables: [table] }] });
    if (path.endsWith("/current")) return json({ tenantId, branchId: branchA, actorId: otherId, device: pos });
    if (path.endsWith("/pos-devices")) return json([pos]);
    if (path.endsWith("/counter")) return json({ deviceId: receiptId, configured: true, status: "OPEN", shiftId: receiptId });
    if (path.endsWith("/pos-options")) return json({ tenantId, branchId: branchA, productId: otherId, available: true,
      groups: [{ id: receiptId, name: "Đá", required: true, minSelect: 1, maxSelect: 1,
        items: [{ id: ingredientId, name: "Ít đá", priceDelta: 0, topping: false },
          { id: otherId, name: "Nhiều đá", priceDelta: 0, topping: false }] }] });
    if (path.endsWith("/products")) return json([{ id: otherId, tenantId, productName: "Trà", isAvailable: true, isTopping: false, status: "ACTIVE",
      variants: [{ id: branchB, sizeName: "M", isActive: true, basePrice: 10000 }] }]);
    if (opts?.method === "POST") {
      const body = bodyOf(opts);
      posted.push(body);
      if (path.endsWith("/orders")) orderId = String(body.orderId); else version++;
      return json({ operationId: version === 0 ? null : otherId, order: order() }, path.endsWith("/send-to-kitchen") ? 202 : 200);
    }
    return json(order());
  });
  inventoryView(<TablesPage />);
  fireEvent.click(await screen.findByText("Bàn A"));
  expect(await screen.findByRole("button", { name: "Trà M · 10.000 đ" })).toBeDisabled();
  await click("Mở đơn tại bàn");
  const tea = () => screen.getByRole("button", { name: "Trà M · 10.000 đ" });
  await waitFor(() => expect(tea()).toBeEnabled());
  fireEvent.click(tea());
  expect(await screen.findByText("Thêm vào đơn")).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/Ít đá/));
  expect(screen.getByLabelText(/Nhiều đá/)).toBeDisabled();
  fill(/Ghi chú/, "không giữ ghi chú này");
  fill(/Số lượng/, "3");
  cleanup();
  endSession();
  Object.assign(table, { status: "OCCUPIED", currentOrderId: orderId, currentAmount: 0 });
  startSession(token({ role: "CASHIER", branch_id: branchA, sub: otherId }));
  inventoryView(<TablesPage />);
  fireEvent.click(await screen.findByText("Bàn A"));
  await screen.findByText(/Có lựa chọn chưa đồng bộ/);
  expect(await screen.findByLabelText(/Ít đá/)).toBeChecked();
  expect(screen.getByLabelText(/Số lượng/)).toHaveValue(3);
  expect(screen.getByLabelText(/Ghi chú/)).toHaveValue("");
  expect(posted).toHaveLength(1);
  fill(/Số lượng/, "1");
  fill(/Ghi chú/, "ít ngọt");
  await click("Thêm vào đơn");
  await click("Gửi bếp · 1 dòng nháp");
  await screen.findByText("Đã ghi nhận yêu cầu gửi bếp.");
  expect(posted).toEqual([
    { orderId: expect.any(String), tableId: ingredientId, shiftId: receiptId, source: "POS", orderType: "DINE_IN" },
    { quantity: 1, variantId: branchB, optionItemIds: [ingredientId], note: "ít ngọt" }, { orderItemIds: [otherId] },
  ]);
});

it("requires explicit selection even with one open counter and keeps waiter away from payment", async () => {
  const { fetcher } = setup("waiter");
  fireEvent.click(await screen.findByText("Bàn A"));
  await screen.findByText("Chọn quầy");
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("/orders/" + branchB))).toBe(false);
  fill(/Quầy và ca đang mở/, receiptId);
  await screen.findByText(/Cà phê/);
  expect(screen.queryByText("Tiền mặt")).toBeNull();
  fireEvent.click(screen.getByText("Thao tác bàn"));
  expect(screen.queryByText("Gộp bàn")).toBeNull();
  expect(screen.queryByText("Tách theo món")).toBeNull();
  expect(screen.getByText("Chuyển món")).toBeVisible();
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("/branch-shifts") || url.endsWith("/counter"))).toBe(false);
});
it("rejects substitute collection on a still active original counter", async () => {
  setup("managerActive");
  fireEvent.click(await screen.findByText("Bàn A"));
  await screen.findByText(/Chỉ thu thay đơn/);
  expect(screen.queryByText("Tiền mặt")).toBeNull();
});
it("requires reason and keeps the original sale on substitute collection", async () => {
  const { writes } = setup("manager");
  fireEvent.click(await screen.findByText("Bàn A"));
  await screen.findByLabelText(/Khách đưa/);
  fill(/Khách đưa/, "12500");
  fill(/Lý do thu thay/, "  "); await click("Kiểm tra khoản thu");
  expect(screen.queryByText("Xác nhận thu")).toBeNull();
  fill(/Lý do thu thay/, "Quầy cũ bị thu hồi");
  await click("Kiểm tra khoản thu"); await click("Xác nhận thu");
  await screen.findByText("Đã thanh toán đủ");
  expect(writes.map(w => w.body)).toEqual([{ paymentMethod: "CASH", amount: 12500, substituteReason: "Quầy cũ bị thu hồi" }]);
});
it.each(["manager", "managerMismatch"])("only reconciles an exact revoked-counter credit with a reason: %s", async mode => {
  const { fetcher, writes } = setup(mode);
  fireEvent.click(await screen.findByText("Bàn A"));
  await click("Đối soát VietQR"); fill(/Mã tham chiếu/, "QA1"); await click("Tra cứu báo có");
  if (mode === "managerMismatch") {
    await screen.findByText(/Cần đúng một báo có/);
    expect(fetcher.mock.calls.some(([url]) => url.endsWith("/reconcile"))).toBe(false);
    return;
  }
  expect(await screen.findByText("Xác nhận đối soát")).toBeDisabled();
  fill(/Lý do đối soát/, "Đã kiểm tra"); await click("Xác nhận đối soát");
  await screen.findByText("Đã thanh toán đủ");
  expect(fetcher.mock.calls.filter(([url]) => url.endsWith("/reconcile")).map(([,o]) => bodyOf(o))).toEqual([{ reason: "Đã kiểm tra" }]);
  expect(writes).toHaveLength(0);
});

it("creates takeaway without a table and retries exactly once with the original key", async () => {
  const { writes } = setup("newQueue");
  await click("Mang đi");
  await click("Tạo đơn mang đi");
  await click("Mở đơn mang đi");
  await click("Gửi lại đúng yêu cầu");
  await waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent("#006 · Đơn"));
  expect(writes).toHaveLength(2);
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[0].key).toBeTruthy();
  expect(writes[0].body).toEqual({ shiftId: receiptId, source: "POS", orderType: "TAKEAWAY", orderId: expect.any(String) });
});
it("offers only collection with reason on a stranded takeaway ticket", async () => {
  const { writes } = setup("managerQueue");
  await click("Mang đi");
  await click("#006");
  expect(screen.queryByText("Tạo đơn mang đi")).toBeNull();
  await screen.findByLabelText(/Khách đưa/);
  fill(/Khách đưa/, "12500");
  fill(/Lý do thu thay/, "Thu hồi quầy");
  await click("Kiểm tra khoản thu"); await click("Xác nhận thu");
  await screen.findByText("Đã thanh toán đủ");
  expect(writes.map(w => w.body)).toEqual([{ paymentMethod: "CASH", amount: 12500, substituteReason: "Thu hồi quầy" }]);
});
it("keeps table-bound orders out of the takeaway dialog", async () => {
  setup();
  await click("Mang đi"); await click("#006");
  await screen.findByText(/Đơn không thuộc bàn/);
  expect(screen.queryByLabelText(/Khách đưa/)).toBeNull();
});
it("does not expose the queue to a waiter", async () => {
  setup("waiter");
  await screen.findByText("Bàn A");
  expect(screen.queryByText("Mang đi")).toBeNull();
});

it("requires a published policy before rendering any contact inputs", async () => {
  setup("offQueue");
  await click("Mang đi"); await click("#006"); await click("Liên hệ gọi món (tùy chọn)");
  await screen.findByText(/chưa đủ điều kiện lưu liên hệ/);
  expect(screen.queryByLabelText("Tên khách")).toBeNull();
});
it("writes, reloads and removes optional contact under successive order versions", async () => {
  setup("contactQueue");
  await click("Mang đi"); await click("#006"); await click("Liên hệ gọi món (tùy chọn)");
  await screen.findByText(/Lưu 3 ngày/);
  fill(/Tên khách/, "Khách thử");
  await click("Lưu liên hệ");
  await click("Liên hệ gọi món (tùy chọn)");
  expect(await screen.findByLabelText("Tên khách")).toHaveValue("Khách thử");
  await click("Xóa liên hệ"); await click("Xác nhận xóa liên hệ");
  await click("Liên hệ gọi món (tùy chọn)");
  expect(await screen.findByLabelText("Tên khách")).toHaveValue("");
  expect(JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).not.toContain("Khách thử");
});
it("keeps contact hidden from D08", async () => {
  setup("managerQueue");
  await click("Mang đi"); await click("#006");
  await screen.findByLabelText(/Lý do thu thay/);
  expect(screen.queryByText("Liên hệ gọi món (tùy chọn)")).toBeNull();
});

it("previews a conserved split, selects bills out of order and allows QR on the last balance only", async () => {
  const { writes } = setup();
  await open();
  await click("Chia đều");
  fill(/Số người/, "1");
  expect(screen.getByText("Xác nhận chia đều")).toBeDisabled();
  fill(/Số người/, "3");
  expect(screen.getByText("Bill 1 · 4.167 đ")).toBeVisible();
  expect(screen.getByText("Bill 2 · 4.167 đ")).toBeVisible();
  expect(screen.getByText("Bill 3 · 4.166 đ")).toBeVisible();
  expect(writes).toHaveLength(0);
  await click("Xác nhận chia đều");
  await click("Chọn bill 3");
  expect(writes[0]).toMatchObject({ version: '"3"', body: { people: 3, total: 12500 } });
  expect(screen.queryByText("VietQR")).toBeNull();
  fill(/Khách đưa/, "5000");
  fill(/Số tiền thu/, "4167");
  expect(screen.getByText("Kiểm tra khoản thu")).toBeDisabled();
  fill(/Số tiền thu/, "4166");
  await click("Kiểm tra khoản thu"); await click("Xác nhận thu");
  await waitFor(() => expect(screen.queryByText("Chọn bill 3")).toBeNull());
  await click("Chọn bill 2");
  expect(screen.queryByText("Chia lại")).toBeNull();
  expect(screen.queryByText("VietQR")).toBeNull();
  await click("Thẻ POS"); fill(/Mã giao dịch/, "card-bill-two");
  await click("Kiểm tra khoản thu"); await click("Xác nhận thu");
  await waitFor(() => expect(screen.queryByText("Chọn bill 2")).toBeNull());
  await click("Chọn bill 1");
  await waitFor(() => expect(screen.getByText("VietQR")).toBeEnabled());
  expect(writes[1].body).toMatchObject({ billNumber: 3, amount: 4166 });
  expect(writes[2].body).toMatchObject({ billNumber: 2, amount: 4167 });
  expect(screen.getByLabelText(/Số tiền thu/)).toHaveValue("4167");
});

it("withholds payment for a mismatched bill summary", async () => {
  const { writes } = setup("badBills");
  await open();
  await screen.findByText("Đọc lại bill");
  expect(screen.queryByLabelText(/Số tiền thu/)).toBeNull();
  expect(writes).toHaveLength(0);
});

it.each(["Chuyển bàn", "Chuyển món", "Gộp bàn", "Tách theo món"])("confirms %s with scoped destinations", async action => {
  const { writes, fetcher } = setup("transfer");
  fireEvent.click(await screen.findByText("Bàn A"));
  fireEvent.click(await screen.findByText("Thao tác bàn"));
  await click(action);
  const merge = action === "Gộp bàn";
  expect(screen.queryByRole("option", { name: merge ? /Bàn B/ : /Bàn C/ })).toBeNull();
  fill(/Bàn đích/, merge ? otherId : receiptId);
  if (action !== "Chuyển bàn" && !merge) {
    expect(screen.getByText("Kiểm tra bàn đích")).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Cà phê/ }));
  }
  await click("Kiểm tra bàn đích");
  expect(writes).toHaveLength(0);
  await click("Xác nhận " + action.toLowerCase());
  await waitFor(() => expect(screen.queryByText("Thao tác bàn")).toBeNull());
  expect(writes).toHaveLength(1);
  expect(writes[0].version).toBe('"3"');
  expect(writes[0].key).toBeTruthy();
  if (merge) expect(writes[0].body).toEqual({ targetOrderId: receiptId, orderItemIds: [otherId, branchA] });
  else if (action === "Chuyển bàn") expect(writes[0].body).toEqual({ targetTableId: receiptId });
  else expect(writes[0].body).toMatchObject({ newTableId: receiptId, orderItemIds: [otherId] });
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("/send-to-kitchen"))).toBe(false);
});

it("sends a paid takeaway line once and keeps the completed payment", async () => {
  const { writes } = setup("paidQueue");
  await click("Mang đi");
  await click("#006");
  await screen.findByLabelText(/Khách đưa/);
  fill(/Khách đưa/, "12500");
  await click("Kiểm tra khoản thu");
  await click("Xác nhận thu");
  await waitFor(() => expect(screen.queryByLabelText(/Khách đưa/)).toBeNull());
  await click("Gửi bếp · 1 dòng nháp");
  await waitFor(() => expect(screen.queryByText("Gửi bếp · 1 dòng nháp")).toBeNull());
  expect(writes.map(w => w.body)).toEqual([{ paymentMethod: "CASH", amount: 12500 }, { orderItemIds: [otherId] }]);
  expect(writes[1].key).toBeTruthy();
  expect(writes[1].version).toBe('"4"');
});

it("resubscribes only to the current branch and reloads the overview after a disconnect", async () => {
  const { fetcher, writes } = setup();
  await screen.findByText("Bàn A");
  const calls = () => fetcher.mock.calls.filter(([url]) => {
    const request = new URL(url);
    return request.pathname.endsWith("/overview") && request.searchParams.get("branchId") === branchA;
  }).length;
  const initial = calls();
  expect(initial).toBeGreaterThan(0);
  const connection = realtime.connect.mock.calls.at(-1)?.[0];
  if (!connection) throw new Error("Missing STOMP connection");
  connection.onDisconnect?.();
  await screen.findByText(/Mất kết nối cập nhật bàn/);
  connection.onConnect?.();
  expect(realtime.subscribe).toHaveBeenLastCalledWith("/topic/tenants/" + tenantId + "/branches/" + branchA + "/tables", expect.any(Function));
  await waitFor(() => expect(calls()).toBeGreaterThan(initial));
  expect(screen.queryByText(/Mất kết nối cập nhật bàn/)).toBeNull();
  expect(writes).toHaveLength(0);
});

it("binds the POS edit to current kitchen parts and keeps the table when preparation changes", async () => {
  const { writes } = setup("sentChange");
  await open();
  fireEvent.change(await screen.findByLabelText(/Dòng đã gửi/), { target: { value: otherId } });
  await screen.findByText(/Phần 1 · Đã làm xong/);
  fireEvent.change(screen.getByLabelText(/Thao tác$/), { target: { value: "edit" } });
  fireEvent.change(screen.getByLabelText("Số lượng mới"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText(/Lý do thay đổi/), { target: { value: "INPUT_ERROR" } });
  await screen.findByText("Quản lý QA");
  fireEvent.change(screen.getByLabelText(/Người duyệt/), { target: { value: receiptId } });
  fireEvent.change(screen.getByLabelText("PIN phê duyệt"), { target: { value: "1234" } });
  await click("Xác nhận thay món");
  await waitFor(() => expect(writes).toHaveLength(1));
  await screen.findByText(/Bếp đã đổi trạng thái/);
  expect(writes).toHaveLength(1);
  expect(writes[0].version).toBe('"3"');
  expect(writes[0].key).toBeTruthy();
  expect(writes[0].body).toMatchObject({ expected: [{ partId: ingredientId, state: "DONE" }],
    quantity: 2, approverId: receiptId, reason: "INPUT_ERROR" });
  expect(screen.queryByText(/Bếp đã xác nhận hủy/)).toBeNull();
});
it("groups sizes, shows an optional image and calculates the line including required toppings", async () => {
  const { writes } = setup("photos");
  await open();
  fireEvent.click(await screen.findByText("Thêm món"));
  const search = await screen.findByLabelText("Tìm món");
  fireEvent.change(search, { target: { value: "sữa" } });
  const card = await screen.findByRole("button", { name: /Trà sữa/ });
  expect(screen.getAllByRole("button", { name: /Trà sữa/ })).toHaveLength(1);
  expect(card.querySelector("[style*=menu-cafe]")).toBeTruthy();
  await click("Ẩn ảnh");
  expect(card.querySelector("[style*=menu-cafe]")).toBeNull();
  fireEvent.click(card);
  expect(await screen.findByText("Thêm vào đơn")).toBeDisabled();
  await click("L · 39.000 đ");
  expect(screen.getByText("Thêm vào đơn")).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/Trân châu/));
  fireEvent.click(screen.getByLabelText("Tăng số lượng"));
  expect(screen.getByText("Thêm vào đơn")).toBeEnabled();
  expect(screen.getByText("88.000 đ")).toBeInTheDocument();
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  await click("← Thực đơn");
  expect(screen.getByLabelText(/Trân châu/)).toBeChecked();
  await click("← Thực đơn");
  confirm.mockRestore();
  expect(search).toHaveValue("sữa");
  expect(screen.queryByText("Thêm vào đơn")).toBeNull();
  expect(writes).toHaveLength(0);
});

it.each(["noQr", "wrongBranch"])("blocks QR creation when branch is unavailable (%s)", async mode => {
  const { writes } = setup(mode);
  await open();
  await screen.findByText("Kiểm tra lại VietQR");
  expect(screen.getByRole("button", { name: "VietQR" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Tiền mặt" })).toBeEnabled();
  expect(screen.queryByText(/Tạo mã cho/)).toBeNull();
  expect(writes).toHaveLength(0);
});

it("requires an explicit reason and confirmation to discard an unsent draft", async () => {
  const { writes } = setup("discard");
  await open();
  await click("Bỏ đơn nháp");
  await click("Giữ đơn");
  expect(writes).toHaveLength(0);
  await click("Bỏ đơn nháp");
  fill(/Lý do hủy đơn/, "Khác");
  fill(/Lý do khác/, "   ");
  expect(screen.getByText("Xác nhận bỏ đơn")).toBeDisabled();
  fill(/Lý do khác/, "  Khách về  ");
  await click("Xác nhận bỏ đơn");
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].body).toEqual({ reason: "Khách về" });
  expect(writes[0].version).toBe('"3"');
});

it("switches between menu, transfer and checkout without writing or losing the search", async () => {
  const { writes } = setup("photos");
  fireEvent.click(await screen.findByText("Bàn A"));
  const search = await screen.findByLabelText("Tìm món");
  expect(search.closest("dialog")).toHaveClass("order-desk");
  fireEvent.change(search, { target: { value: "sữa" } });
  await click("Thao tác bàn");
  expect(screen.getByText("Chuyển bàn")).toBeVisible();
  await click("Thao tác bàn");
  await click("Thanh toán");
  expect(await screen.findByRole("region", { name: "Thanh toán đơn" })).toHaveFocus();
  expect(screen.getByRole("button", { name: /Trà sữa/ })).toBeDisabled();
  await click("Thêm món");
  expect(search).toHaveValue("sữa");
  expect(screen.getByRole("button", { name: /Trà sữa/ })).toBeEnabled();
  expect(writes).toHaveLength(0);
});
