import { clearItem } from "./itemDraft";
import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionSnapshot, registerSessionCleanup } from "@/shared/auth/session";
import { uuidString } from "@/shared/lib/uuid-schema";
import { branchShifts, counter } from "./shift";
import { registers, type Device } from "./register";

type Schema = components["schemas"];
const uuid = uuidString();
const optional = z.string().nullish().transform(s => s ?? undefined);
const money = z.number().int().nonnegative();
const payment = z.object({
  paymentId: uuid, paymentMethod: z.enum(["CARD", "CASH", "OTHER", "VIETQR"]),
  status: z.enum(["PENDING", "FAILED", "COMPLETED"]), amount: money, transactionReference: optional,
}) satisfies z.ZodType<Schema["Order_Payment"]>;
const line = z.object({
  orderItemId: uuid, quantity: z.number().int().positive(), note: optional,
  status: z.enum(["DRAFT", "QUEUED", "IN_PROGRESS", "DONE", "SERVED", "CANCELLED"]),
  quote: z.object({ variantId: uuid, productName: optional, variantName: optional, unitPriceSnapshot: money,
    options: z.array(z.object({ optionItemId: uuid, optionName: optional, priceDeltaSnapshot: z.number().int() })) }),
}) satisfies z.ZodType<Schema["Order_Item"]>;
const discountInput = z.object({
  type: z.enum(["PERCENT", "AMOUNT"]), requestedValue: z.number().nonnegative(), reason: z.string(),
});
const ticket = z.object({
  orderId: uuid, tenantId: uuid, branchId: uuid, tableId: uuid.nullish().transform(id => id ?? null),
  orderType: z.enum(["DINE_IN","TAKEAWAY"]).optional(), queueNo: z.string().nullish(), shiftId: uuid, version: z.number().int(),
  holdsTable: z.boolean(), status: z.enum(["DRAFT","PENDING","PAID","PARTIALLY_REFUNDED","REFUNDED","CANCELLED"]),
  finalPayable: money, paidTotal: money, balanceDue: money, items: line.array(), payments: payment.array(),
  orderDiscount: discountInput.extend({ appliedAmount: money }).nullable().transform(value => value ?? undefined).optional(),
  batches: z.array(z.object({ batchId: uuid, parts: z.array(z.object({ orderItemId: uuid, ticketId: uuid })) })).optional(),
  lineDiscounts: z.array(discountInput.extend({ orderItemId: uuid, totalDiscount: money })).optional(),
}) satisfies z.ZodType<Schema["Order_View"]>;
const session = z.object({ orderId: uuid, amount: money.positive(), reference: z.string().min(1),
  status: z.enum(["PENDING","PAID","CANCELED","EXPIRED","REVIEW"]), expiresAt: z.string().datetime({ offset: true }), qrCode: optional,
}) satisfies z.ZodType<Schema["Order_VietQrSessionResponse"]>;
const receipt = z.object({ orderId: uuid, printContent: z.string().min(1), isReprint: z.boolean(), printJobId: optional,
}) satisfies z.ZodType<Schema["Order_PrintReceiptResponse"]>;
export type Ticket = z.infer<typeof ticket>;
export type QrSession = z.infer<typeof session>;
export type Sale = { tableId: string | null; orderId: string; shiftId: string };
export type Command = Sale & { key: string; version: number } & (
  | { kind: "discard"; body: { reason: string } }
  | { kind: "release-table" }
  | { kind: "move-table"; body: Schema["Order_MoveTableInput"] }
  | { kind: "move-items" | "split"; body: Schema["Order_SplitOrderInput"] }
  | { kind: "merge"; targetTable: string; body: Schema["Order_MergeOrderInput"] }
  | { kind: "create"; body: Schema["Order_Create"] }
  | { kind: "items"; body: Schema["Order_ItemInput"] }
  | { kind: "send-to-kitchen"; body: Schema["Order_Send"] }
  | { kind: "equal-bills"; body: Schema["Order_EqualBillRequest"] }
  | { kind: "pay"; body: Schema["Order_PaymentInput"] }
  | { kind: "vietqr"; amount: number }
);
const prefix = "/api/v1/orders";
function scope() {
  const c = getSessionSnapshot()?.claims;
  if (!c?.branchId || c.profile !== "tenant" || !["CASHIER","WAITER","MANAGER","OWNER"].includes(c.role)) throw new ApiError("Cần phiên thu ngân đúng chi nhánh.", 403);
  return c;
}
function path(orderId: string) { scope(); return prefix + "/" + uuid.parse(orderId); }
const choice = z.object({ shiftId: uuid, label: z.string().min(1) }) satisfies z.ZodType<Schema["Cashflow_OrderCounterChoice"]>;
export class SubstituteRegisterRequired extends ApiError {
  constructor(readonly devices: Device[]) {
    super("Chọn quầy nhận tiền cho đơn của quầy đã thu hồi.", 403);
  }
}

export async function orderDrawers(signal: AbortSignal, orderId?: string) {
  const { role } = scope();
  if (role === "WAITER") return choice.array().parse(await apiClient("/api/v1/cashbook/order-counters", { signal }));
  if (role === "CASHIER") return [await openDrawer(signal)];
  if (!orderId) throw new ApiError("Chỉ xử lý thay đơn tồn của quầy bị thu hồi.", 403);
  const [{ all, current }, shifts] = await Promise.all([registers(signal), branchShifts(signal)]);
  const order = ticket.parse(await apiClient(path(orderId), { signal }));
  const shift = shifts.find(s => s.shiftId === order.shiftId && s.status === "OPEN" &&
    all.some(d => d.deviceId === s.deviceId && d.status === "REVOKED"));
  if (!shift || order.orderId !== orderId || order.balanceDue <= 0)
    throw new ApiError("Chỉ thu thay đơn còn nợ của quầy đã thu hồi.", 403);
  if (!current) {
    const active = all.filter(device => device.status === "ACTIVE");
    if (active.length) throw new SubstituteRegisterRequired(active);
    throw new ApiError("Chi nhánh cần quầy hoạt động để thu thay.", 409);
  }
  return [{ shiftId: shift.shiftId, label: shift.label }];
}
async function openDrawer(signal: AbortSignal) {
  const { all, current } = await registers(signal);
  if (!current) {
    const hasActiveRegister = all.some(device => device.status === "ACTIVE");
    throw new ApiError(
      hasActiveRegister ? "Chọn quầy trong Ca làm việc trước khi bán hoặc thu tiền."
        : "Chi nhánh chưa có quầy hoạt động. Nhờ quản lý đăng ký quầy trong Ca làm việc.",
      409,
    );
  }
  const state = await counter(current.deviceId, signal);
  if (!state.shiftId || state.status !== "OPEN") throw new ApiError("Cần ca đang mở tại quầy.", 409);
  return { label: current.label, shiftId: state.shiftId };
}
export function checked(data: unknown, sale: Sale, closing?: "CANCELLED" | "PAID") {
  const value = ticket.parse(data);
  const c = scope();
  const takeaway = sale.tableId === null;
  const wrongKind = takeaway
    ? value.orderType !== "TAKEAWAY" || value.holdsTable || !/^\d{3,10}$/.test(value.queueNo ?? "")
    : value.orderType === "TAKEAWAY" || (!closing && !value.holdsTable);
  if (wrongKind || value.orderId !== sale.orderId || value.branchId !== c.branchId || value.tenantId !== c.tenantId ||
    value.tableId !== sale.tableId || value.shiftId !== sale.shiftId || (closing && (value.holdsTable || value.status !== closing)))
    throw new ApiError("Đơn không thuộc bàn và ca hiện tại. Vui lòng kiểm tra quầy gốc.", 409);
  if (value.status === "PAID" && (value.balanceDue !== 0 || value.finalPayable !== value.paidTotal))
    throw new ApiError("Cần kiểm tra lại số tiền trên đơn.", 502);
  return value;
}
export async function readTicket(sale: Sale, signal: AbortSignal) {
  const order = checked(await apiClient(path(sale.orderId), { signal }), sale);
  if (!signal.aborted && order.status === "PAID") codes.delete(order.orderId);
  return order;
}

export async function readTableOrder(tableId: string, orderId: string, signal: AbortSignal) {
  const { tenantId, branchId } = scope();
  const order = ticket.parse(await apiClient(path(orderId), { signal, cache: "no-store" }));
  if (order.tenantId !== tenantId || order.branchId !== branchId || order.orderId !== orderId ||
      order.tableId !== tableId || order.orderType === "TAKEAWAY" || !order.holdsTable) {
    throw new ApiError("Đơn không còn thuộc bàn này. Hãy cập nhật sơ đồ bàn.", 409);
  }
  return order;
}
const breakdown = z.object({
  version: money, total: money, people: money.max(2147483647),
  paid: z.record(z.string(), money),
}) satisfies z.ZodType<Schema["Order_Breakdown"]>;

export function share(total: number, count: number, number: number) {
  const dong = BigInt(total);
  const people = BigInt(count);
  return Number(dong / people + (BigInt(number) <= dong % people ? 1n : 0n));
}
export async function readBills(order: Ticket, signal: AbortSignal) {
  const state = breakdown.parse(await apiClient(path(order.orderId) + "/equal-bills", { signal }));
  const { total, people, paid } = state;
  const rows = Object.entries(paid);
  if (state.version !== order.version || total !== order.finalPayable || people === 1 || people > total ||
      rows.some(([n, value]) => !/^[1-9]\d*$/.test(n) || Number(n) > people || value > share(total, people, Number(n))) ||
      (people && rows.reduce((sum, [, value]) => sum + value, 0) !== order.paidTotal)) {
    throw new ApiError("Số dư bill đã thay đổi. Đọc lại đơn.", 409);
  }
  return state;
}
const pending = new Map<string, Command>();
const codes = new Map<string, QrSession>();
registerSessionCleanup(() => { pending.clear(); codes.clear(); });
function pendingKey(tableId: string | null, orderId?: string) {
  return tableId ?? ("takeaway-" + (orderId ?? "new"));
}
export function unresolved(tableId: string | null, orderId?: string) {
  const creating = pending.get(pendingKey(null));
  if (tableId === null && creating && (!orderId || creating.orderId === orderId)) return creating;
  return pending.get(pendingKey(tableId, orderId));
}
const queued = z.object({ orderId: uuid, queueNo: z.string().regex(/^\d{3,10}$/) }).strict() satisfies z.ZodType<Schema["Order_TakeawayTicket"]>;
export async function takeawayQueue(signal: AbortSignal) {
  if (scope().role === "WAITER") throw new ApiError("Không có quyền xem hàng đợi.", 403);
  return queued.array().parse(await apiClient(prefix + "/takeaway-queue", { signal }));
}
export function activeQr(orderId: string) { return codes.get(orderId); }
export async function menu(signal: AbortSignal) {
  const c = scope();
  const variant = z.object({ id: uuid, sizeName: z.string(), basePrice: money, isActive: z.boolean() });
  const product = z.object({ id: uuid, tenantId: uuid, productName: z.string(), status: z.enum(["ACTIVE","INACTIVE","OUT_OF_STOCK"]),
    isAvailable: z.boolean(), unavailableReason: optional, imageUrl: optional, categoryName: optional, categoryId: optional,
    variants: variant.array(), isTopping: z.boolean() }) satisfies z.ZodType<Schema["Catalog_ProductResponse"]>;
  const products = product.array().parse(await apiClient("/api/v1/products", { signal, params: { isTopping: false, branchId: c.branchId } }));
  if (products.some(p => p.tenantId !== c.tenantId)) throw new ApiError("Thực đơn không thuộc gian hàng.", 403);
  return products.filter(p => !p.isTopping);
}
export async function commit(command: Command, signal: AbortSignal) {
  const { role } = scope();
  if ((role === "WAITER" && ["pay","vietqr","discard","release-table","equal-bills","merge","split"].includes(command.kind)) ||
      ((role === "OWNER" || role === "MANAGER") && (command.kind !== "pay" || !command.body.substituteReason?.trim())))
    throw new ApiError("Không đủ quyền hoặc thiếu lý do xử lý thay.", 403);
  const { tableId, orderId, key, version, kind } = command;
  const slot = pendingKey(tableId, kind === "create" ? undefined : orderId);
  if (pending.has(slot) && pending.get(slot) !== command) throw new ApiError("Còn yêu cầu chưa rõ kết quả.", 409);
  pending.set(slot, command);
  try {
    const data = await apiClient(kind === "create" ? prefix : path(orderId) + "/" + kind, {
      method: "POST", signal, idempotencyKey: key,
      headers: kind === "create" || kind === "vietqr" ? {} : { "If-Match": '"' + version + '"' },
      body: kind === "vietqr" || kind === "release-table" ? undefined : command.body,
    });
    if (kind === "vietqr") {
      const qr = session.parse(data);
      if (qr.orderId !== orderId || qr.amount !== command.amount) throw new ApiError("Mã thanh toán không khớp đơn.", 502);
      codes.set(orderId, qr);
    } else {
      const result = z.object({ order: ticket, operationId: uuid.nullish() }).parse(data);
      const expected = command.kind === "merge"
        ? { ...command, tableId: command.targetTable, orderId: command.body.targetOrderId }
        : command.kind === "move-table" ? { ...command, tableId: command.body.targetTableId } : command;
      checked(result.order, expected, kind === "discard" ? "CANCELLED" : kind === "release-table" ? "PAID" : undefined);
    }
    if (!signal.aborted && (kind === "items" || kind === "discard")) clearItem(command);
    if (pending.get(slot) === command) pending.delete(slot);
  } catch (error) {
    if (error instanceof ApiError && [400,403,404,409,412,422,428].includes(error.status) && pending.get(slot) === command)
      pending.delete(slot);
    throw error;
  }
}
export async function qrStatus(qr: QrSession, signal: AbortSignal, cancel = false) {
  const result = session.parse(await apiClient(path(qr.orderId) + "/vietqr/" + encodeURIComponent(qr.reference), { method: cancel ? "DELETE" : "GET", signal }));
  if (result.orderId !== qr.orderId || result.reference !== qr.reference || result.amount !== qr.amount) throw new ApiError("Sai phiên VietQR.", 502);
  if (cancel && ["CANCELED","EXPIRED"].includes(result.status)) codes.delete(qr.orderId);
  return result;
}
export type CheckoutBranch = { branchId: string; name: string; address?: string; phone?: string; vietQrReady?: boolean };

export async function checkoutBranch(order: Ticket, signal: AbortSignal) {
  const session = getSessionSnapshot()?.claims;
  if (session?.role !== "CASHIER" || session.branchId !== order.branchId || session.tenantId !== order.tenantId)
    throw new Error("Đơn không thuộc chi nhánh đang làm việc.");
  const branch = await apiClient<CheckoutBranch>("/api/v1/auth/staffs/current-branch", { signal, cache: "no-store" });
  if (branch.branchId !== order.branchId || !branch.name?.trim()) throw new Error("Không xác định được chi nhánh.");
  return branch;
}

export async function printReceipt(order: Ticket, reprint: boolean, signal: AbortSignal, tableName?: string, branch?: CheckoutBranch) {
  if (scope().role !== "CASHIER" || order.status !== "PAID" || order.balanceDue !== 0) throw new ApiError("Đơn chưa tất toán.", 409);
  const session = getSessionSnapshot();
  if (session?.claims.branchId !== order.branchId || session.claims.tenantId !== order.tenantId ||
    (branch && branch.branchId !== order.branchId)) throw new Error("Sai chi nhánh in.");
  const shop = session.tenantName || session.profile?.tenantName;
  const name = branch?.name;
  const body = { reprint, dispatchToPrintHub: true,
    storeName: shop && name && !name.startsWith(shop) ? shop + " - " + name : name || shop || undefined,
    storeAddress: branch?.address, storePhone: branch?.phone, tableName: order.tableId ? tableName : undefined,
    cashierName: session.profile?.fullName || undefined,
  } satisfies Schema["Order_PrintReceiptRequest"];
  const result = receipt.parse(await apiClient(path(order.orderId) + "/print/receipt", { method: "POST", body, signal }));
  if (result.orderId !== order.orderId || result.isReprint !== reprint) throw new ApiError("Kiểm tra lại biên nhận.", 502);
  return result;
}

export async function readReviewOrder(orderId: string, signal: AbortSignal) {
  const claims = scope();
  const order = ticket.parse(await apiClient(path(orderId), { signal, cache: "no-store" }));
  if (order.orderId !== orderId || order.tenantId !== claims.tenantId || order.branchId !== claims.branchId)
    throw new ApiError("Đơn không thuộc chi nhánh hiện tại.", 403);
  return order;
}

export async function reviewCredit(order: Ticket, reference: string, signal: AbortSignal, reason?: string, transactionId?: string) {
  if (!["OWNER","MANAGER"].includes(scope().role) || !/^[A-Za-z0-9_-]+$/.test(reference))
    throw new ApiError("Kiểm tra mã tham chiếu và quyền đối soát.", 403);
  const base = path(order.orderId) + "/vietqr/" + reference;
  const qr = session.parse(await apiClient(base, { signal }));
  if (qr.orderId !== order.orderId || qr.reference !== reference || qr.status !== "REVIEW" || qr.amount !== order.balanceDue)
    throw new ApiError("Phiên không khớp số dư hoặc không chờ đối soát.", 409);
  const rows = z.object({ transactionId: z.string().min(1), amount: money, status: z.string() }).array()
    .parse(await apiClient(base + "/receipts", { signal }));
  const row = rows[0];
  if (rows.length !== 1 || !row || row.amount !== qr.amount || row.status !== "REVIEW_COUNTER_REVOKED")
    throw new ApiError("Cần đúng một báo có đang chờ khớp số tiền.", 409);
  if (reason !== undefined) {
    const body = { reason: reason.trim() } satisfies Schema["Order_VietQrReconcileRequest"];
    if (row.transactionId !== transactionId) throw new ApiError("Báo có đã thay đổi.", 409);
    if (!body.reason || body.reason.length > 255) throw new ApiError("Nhập lý do đối soát.", 400);
    await apiClient(base + "/reconcile", { method: "POST", signal, body });
  }
  return row;
}

const optionMenu = z.object({
  tenantId: uuid, branchId: uuid, productId: uuid, available: z.boolean(), unavailableReason: optional,
  groups: z.array(z.object({
    id: uuid, name: z.string(), required: z.boolean(), minSelect: z.number().int().nonnegative(),
    maxSelect: z.number().int().nonnegative(),
    items: z.array(z.object({ id: uuid, name: z.string(), priceDelta: z.number().finite(), topping: z.boolean() })),
  })),
}) satisfies z.ZodType<Schema["Catalog_PosOptionsResponse"]>;

export async function menuOptions(productId: string, signal: AbortSignal) {
  const c = scope();
  const result = optionMenu.parse(await apiClient("/api/v1/products/" + uuid.parse(productId) + "/pos-options", { signal }));
  if (result.tenantId !== c.tenantId || result.branchId !== c.branchId || result.productId !== productId)
    throw new ApiError("Tùy chọn không khớp món hoặc chi nhánh.", 403);
  return result;
}
