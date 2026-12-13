import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionSnapshot, registerSessionCleanup } from "@/shared/auth/session";
import { counter } from "./shift";
import { registers } from "./register";

type Schema = components["schemas"];
const uuid = z.string().uuid();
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
const ticket = z.object({
  orderId: uuid, tenantId: uuid, branchId: uuid, tableId: uuid, shiftId: uuid, version: z.number().int(),
  holdsTable: z.boolean(), status: z.enum(["DRAFT","PENDING","PAID","PARTIALLY_REFUNDED","REFUNDED","CANCELLED"]),
  finalPayable: money, paidTotal: money, balanceDue: money, items: line.array(), payments: payment.array(),
}) satisfies z.ZodType<Schema["Order_View"]>;
const session = z.object({ orderId: uuid, amount: money.positive(), reference: z.string().min(1),
  status: z.enum(["PENDING","PAID","CANCELED","EXPIRED","REVIEW"]), expiresAt: z.string().datetime({ offset: true }), qrCode: optional,
}) satisfies z.ZodType<Schema["Order_VietQrSessionResponse"]>;
const receipt = z.object({ orderId: uuid, printContent: z.string().min(1), isReprint: z.boolean(), printJobId: optional,
}) satisfies z.ZodType<Schema["Order_PrintReceiptResponse"]>;
export type Ticket = z.infer<typeof ticket>;
export type QrSession = z.infer<typeof session>;
export type Sale = { tableId: string; orderId: string; shiftId: string };
export type Command = Sale & { key: string; version: number } & (
  | { kind: "discard" }
  | { kind: "create"; body: Schema["Order_Create"] }
  | { kind: "items"; body: Schema["Order_ItemInput"] }
  | { kind: "send-to-kitchen"; body: Schema["Order_Send"] }
  | { kind: "pay"; body: Schema["Order_PaymentInput"] }
  | { kind: "vietqr"; amount: number }
);
const prefix = "/api/v1/orders";
function scope() {
  const c = getSessionSnapshot()?.claims;
  if (!c?.branchId || c.profile !== "tenant" || c.role !== "CASHIER") throw new ApiError("Cần phiên thu ngân đúng chi nhánh.", 403);
  return c;
}
function path(orderId: string) { scope(); return prefix + "/" + uuid.parse(orderId); }
export async function openDrawer(signal: AbortSignal) {
  scope();
  const { current } = await registers(signal);
  if (!current) throw new ApiError("Chọn quầy trước khi bán hàng.", 409);
  const state = await counter(current.deviceId, signal);
  if (!state.shiftId || state.status !== "OPEN") throw new ApiError("Cần ca đang mở tại quầy.", 409);
  return { label: current.label, shiftId: state.shiftId };
}
function checked(data: unknown, sale: Sale, discarded = false) {
  const value = ticket.parse(data);
  const c = scope();
  if (value.orderId !== sale.orderId || value.branchId !== c.branchId || value.tenantId !== c.tenantId ||
    value.tableId !== sale.tableId || value.shiftId !== sale.shiftId || (discarded ? value.holdsTable || value.status !== "CANCELLED" : !value.holdsTable))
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
const pending = new Map<string, Command>();
const codes = new Map<string, QrSession>();
registerSessionCleanup(() => { pending.clear(); codes.clear(); });
export function unresolved(tableId: string) { return pending.get(tableId); }
export function activeQr(orderId: string) { return codes.get(orderId); }
export async function menu(signal: AbortSignal) {
  const c = scope();
  const variant = z.object({ id: uuid, sizeName: z.string(), basePrice: money, isActive: z.boolean() });
  const product = z.object({ id: uuid, tenantId: uuid, productName: z.string(), status: z.enum(["ACTIVE","INACTIVE","OUT_OF_STOCK"]),
    variants: variant.array(), isTopping: z.boolean() }) satisfies z.ZodType<Schema["Catalog_ProductResponse"]>;
  const products = product.array().parse(await apiClient("/api/v1/products", { signal, params: { isTopping: false } }));
  if (products.some(p => p.tenantId !== c.tenantId)) throw new ApiError("Thực đơn không thuộc gian hàng.", 403);
  return products.filter(p => !p.isTopping);
}
export async function commit(command: Command, signal: AbortSignal) {
  scope();
  const { tableId, orderId, key, version, kind } = command;
  if (pending.has(tableId) && pending.get(tableId) !== command) throw new ApiError("Còn yêu cầu chưa rõ kết quả.", 409);
  pending.set(tableId, command);
  try {
    const data = await apiClient(kind === "create" ? prefix : path(orderId) + "/" + kind, {
      method: "POST", signal, idempotencyKey: key,
      headers: kind === "create" || kind === "vietqr" ? {} : { "If-Match": '"' + version + '"' },
      body: kind === "vietqr" || kind === "discard" ? undefined : command.body,
    });
    if (kind === "vietqr") {
      const qr = session.parse(data);
      if (qr.orderId !== orderId || qr.amount !== command.amount) throw new ApiError("Mã thanh toán không khớp đơn.", 502);
      codes.set(orderId, qr);
    } else {
      const result = z.object({ order: ticket, operationId: uuid.nullish() }).parse(data);
      checked(result.order, command, kind === "discard");
    }
    pending.delete(tableId);
  } catch (error) {
    if (error instanceof ApiError && [400,403,404,409,412,422,428].includes(error.status) && pending.get(tableId) === command)
      pending.delete(tableId);
    throw error;
  }
}
export async function qrStatus(qr: QrSession, signal: AbortSignal, cancel = false) {
  const result = session.parse(await apiClient(path(qr.orderId) + "/vietqr/" + encodeURIComponent(qr.reference), { method: cancel ? "DELETE" : "GET", signal }));
  if (result.orderId !== qr.orderId || result.reference !== qr.reference || result.amount !== qr.amount) throw new ApiError("Sai phiên VietQR.", 502);
  if (cancel && ["CANCELED","EXPIRED"].includes(result.status)) codes.delete(qr.orderId);
  return result;
}
export async function printReceipt(order: Ticket, reprint: boolean, signal: AbortSignal) {
  if (order.status !== "PAID" || order.balanceDue !== 0) throw new ApiError("Đơn chưa tất toán.", 409);
  const body = { reprint, dispatchToPrintHub: true } satisfies Schema["Order_PrintReceiptRequest"];
  const result = receipt.parse(await apiClient(path(order.orderId) + "/print/receipt", { method: "POST", body, signal }));
  if (result.orderId !== order.orderId || result.isReprint !== reprint) throw new ApiError("Kiểm tra lại biên nhận.", 502);
  return result;
}
