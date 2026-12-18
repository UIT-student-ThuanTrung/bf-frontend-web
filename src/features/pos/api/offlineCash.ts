import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import { getSessionSnapshot } from "@/shared/auth/session";
import { checked, menu, menuOptions, orderDrawers, type Command } from "./tickets";

const uuid = z.string().uuid();
const line = z.object({
  variantId: uuid, name: z.string().min(1), price: z.number().int().positive(),
  quantity: z.number().int().min(1).max(99), key: uuid,
});
const sale = z.object({
  orderId: uuid, shiftId: uuid, tableId: uuid.nullable(), label: z.string(),
  lines: z.array(line).min(1).max(50), paid: z.number().int().positive(),
  createKey: uuid, payKey: uuid, at: z.number().int().positive(),
  conflict: z.boolean().optional(),
});
export type CashSale = z.infer<typeof sale>;
export type CashItem = Pick<CashSale["lines"][number], "variantId" | "name" | "price">;
export const total = (lines: CashSale["lines"]) => lines.reduce((sum, l) => sum + l.quantity * l.price, 0);

export function cashScope() {
  const c = getSessionSnapshot()?.claims;
  if (c?.profile !== "tenant" || c.role !== "CASHIER" || !c.tenantId || !c.branchId || !c.subject)
    throw new ApiError("Cần phiên thu ngân đúng chi nhánh.", 403);
  return "pos.cash.v1." + JSON.stringify([c.tenantId, c.branchId, c.subject]) + ".";
}

export async function prepareCash(signal: AbortSignal) {
  const [drawer] = await orderDrawers(signal);
  if (!drawer) throw new ApiError("Cần ca đang mở.", 409);
  const items: CashItem[] = [];
  for (const product of await menu(signal)) {
    if (!product.isAvailable || product.status !== "ACTIVE") continue;
    const choices = await menuOptions(product.id, signal);
    if (!choices.available || choices.groups.some(group => group.required || group.minSelect > 0)) continue;
    for (const v of product.variants) {
      if (v.isActive && v.basePrice > 0)
        items.push({ variantId: v.id, name: product.productName + " · " + v.sizeName, price: v.basePrice });
    }
  }
  return { items, shiftId: drawer.shiftId, label: drawer.label };
}

function validate(input: unknown) {
  const row = sale.parse(input);
  if (!Number.isSafeInteger(row.paid) || row.paid !== total(row.lines))
    throw new ApiError("Số tiền lưu trên thiết bị không khớp.", 409);
  return row;
}

export function pendingCash(scope: string) {
  if (scope !== cashScope()) throw new ApiError("Phiên đã đổi.", 403);
  const rows: CashSale[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(scope)) continue;
    const row = validate(JSON.parse(localStorage.getItem(key) ?? "null"));
    if (key !== scope + row.orderId) throw new ApiError("Sai mã đơn chờ.", 409);
    rows.push(row);
  }
  return rows.sort((a, b) => a.at - b.at);
}

export function storeCash(scope: string, input: CashSale) {
  const row = validate(input);
  const rows = pendingCash(scope);
  if (rows.length >= 100 || rows.some(r => r.orderId === row.orderId || (row.tableId && r.tableId === row.tableId)))
    throw new ApiError("Cần đồng bộ đơn chờ trước khi bán tiếp.", 409);
  localStorage.setItem(scope + row.orderId, JSON.stringify(row));
}

export async function replayCash(scope: string, input: CashSale, signal: AbortSignal) {
  const row = validate(input);
  const { tableId, orderId, shiftId } = row;
  function guard() {
    signal.throwIfAborted();
    if (scope !== cashScope() || row.conflict) throw new ApiError("Cần đối soát phiên.", 409);
  }
  guard();
  const [drawer] = await orderDrawers(signal);
  if (drawer?.shiftId !== shiftId) throw new ApiError("Ca đã đổi. Cần đối soát.", 409);
  const base = { tableId, orderId, shiftId };
  async function send(cmd: Extract<Command, { kind: "create" | "items" | "pay" }>) {
    guard();
    const create = cmd.kind === "create";
    const path = "/api/v1/orders" + (create ? "" : "/" + orderId + "/" + cmd.kind);
    const response = await apiClient<{ order: unknown }>(path, {
      method: "POST", signal, idempotencyKey: cmd.key, body: cmd.body,
      headers: create ? {} : { "If-Match": '"' + cmd.version + '"' },
    });
    guard();
    return checked(response.order, base);
  }
  let order = await send({ ...base, kind: "create", key: row.createKey, version: 0,
    body: tableId ? { orderId, shiftId, tableId, source: "POS", orderType: "DINE_IN" }
      : { orderId, shiftId, source: "POS", orderType: "TAKEAWAY" } });
  for (const item of row.lines) {
    order = await send({ ...base, kind: "items", key: item.key, version: order.version,
      body: { variantId: item.variantId, quantity: item.quantity, optionItemIds: [] } });
  }
  const matches = order.items.length === row.lines.length && row.lines.every(l => order.items.some(i =>
    i.quote.variantId === l.variantId && i.quote.unitPriceSnapshot === l.price &&
    i.quantity === l.quantity && !i.quote.options.length && i.status === "DRAFT"));
  if (!matches || order.balanceDue !== row.paid || order.finalPayable !== row.paid || order.paidTotal !== 0)
    throw new ApiError("Giá hoặc nội dung thay đổi. Cần đối soát.", 409);
  const done = await send({ ...base, kind: "pay", key: row.payKey, version: order.version,
    body: { paymentMethod: "CASH", amount: row.paid } });
  if (done.status !== "PAID" || done.paidTotal !== row.paid ||
    !done.payments.some(p => p.paymentMethod === "CASH" && p.amount === row.paid && p.status === "COMPLETED"))
    throw new ApiError("Chưa xác nhận được tiền mặt.", 409);
}
