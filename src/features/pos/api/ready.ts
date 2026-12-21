import { z } from "zod";
import { apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { uuidString } from "@/shared/lib/uuid-schema";

type Schema = components["schemas"];
const id = uuidString();
const scope = { tenantId: id, branchId: id, orderType: z.literal("DINE_IN") };
const progress = z.enum(["QUEUED", "IN_PROGRESS", "DONE", "SERVED", "CANCELLED"]);
const order = z.object({
  ...scope, shiftId: id, orderId: id, tableId: id, holdsTable: z.literal(true),
  items: z.array(z.object({ orderItemId: id, status: progress.or(z.literal("DRAFT")) })),
  batches: z.array(z.object({
    batchId: id, parts: z.array(z.object({ ticketId: id, orderItemId: id })),
  })),
}) satisfies z.ZodType<Schema["Order_View"]>;
const ticket = z.object({
  ...scope, id, batchId: id, status: z.enum(["QUEUED", "IN_PROGRESS", "READY", "SERVED", "CANCELLED"]),
  items: z.array(z.object({
    serviceMode: z.enum(["KDS", "PRINTER", "MANUAL"]).optional(), id: id.optional(), ticketId: id, orderItemId: id, status: progress, productName: z.string().trim().min(1),
  })),
}) satisfies z.ZodType<Schema["Kitchen_KitchenTicketResponse"]>;

export async function readReady(tenant: string, branch: string, table: string, sale: string, shift: string, signal: AbortSignal) {
  const current = order.parse(await apiClient("/api/v1/orders/" + id.parse(sale), { signal }));
  if (current.tenantId !== tenant || current.branchId !== branch || current.tableId !== table ||
      current.orderId !== sale) throw new Error("Đơn không khớp bàn");
  if (current.shiftId !== shift) return { ready: [], watches: [] };
  const active = current.items.filter(i => !["DRAFT", "CANCELLED", "SERVED"].includes(i.status));
  // The production ticket keeps its original order after a transfer. Only the current
  // billing order determines which lines this table can display.
  const parts = current.batches.flatMap(batch => batch.parts
    .filter(part => active.some(i => i.orderItemId === part.orderItemId))
    .map(part => ({ ...part, batchId: batch.batchId })));
  const tickets = await Promise.all([...new Set(parts.map(p => p.ticketId))].map(async key => {
    const result = ticket.parse(await apiClient("/api/v1/kitchen/tickets/" + key, { signal }));
    if (result.tenantId !== tenant || result.branchId !== branch || result.id !== key)
      throw new Error("Phiếu không khớp chi nhánh");
    return result;
  }));
  const watches = tickets.flatMap(t => t.items.flatMap(i =>
    i.id && (i.status === "IN_PROGRESS" || i.status === "QUEUED") &&
    parts.some(part => part.ticketId === t.id && part.batchId === t.batchId && part.orderItemId === i.orderItemId)
      ? [{ itemId: i.id, tableId: table }] : []));
  const ready = active.flatMap(({ orderItemId }) => {
    const expected = parts.filter(p => p.orderItemId === orderItemId);
    const lines = expected.map(part => tickets.find(t => t.id === part.ticketId && t.batchId === part.batchId &&
      (t.status === "IN_PROGRESS" || t.status === "READY"))?.items.find(item =>
        item.ticketId === part.ticketId && item.orderItemId === orderItemId && item.status === "DONE"));
    const first = lines[0];
    return first && lines.every(Boolean) ? [{ orderItemId, name: first.productName }] : [];
  });
  return { ready, watches };
}

const kitchenOrder = ticket.extend({ orderId: id, orderType: z.enum(["DINE_IN", "TAKEAWAY"]) });
export type KitchenLine = z.infer<typeof ticket>["items"][number];
export function lineProgress(sale: Pick<import("./tickets").Ticket, "tenantId" | "branchId" | "orderId" | "batches" | "orderType">, data: unknown) {
  return new Map([...lineDetails(sale, data)].map(([id, row]) => [id, row.status]));
}

export function lineDetails(sale: Pick<import("./tickets").Ticket, "tenantId" | "branchId" | "orderId" | "batches" | "orderType">, data: unknown) {
  const rows = kitchenOrder.array().parse(data);
  if (rows.some(t => t.tenantId !== sale.tenantId || t.branchId !== sale.branchId || t.orderId !== sale.orderId || t.orderType !== (sale.orderType ?? "DINE_IN")))
    throw new Error("Phiếu khác phạm vi đơn");
  const parts = sale.batches?.flatMap(b => b.parts.map(p => ({ ...p, batchId: b.batchId }))) ?? [];
  const result = new Map<string, KitchenLine>();
  for (const part of parts) {
    const matches = rows.filter(t => t.id === part.ticketId && t.batchId === part.batchId)
      .flatMap(t => t.items.filter(i => i.ticketId === t.id && i.orderItemId === part.orderItemId));
    // A partial or ambiguous response cannot establish a line's completion.
    if (matches.length === 1 && parts.filter(p => p.orderItemId === part.orderItemId).length === 1)
      result.set(part.orderItemId, matches[0]);
  }
  return result;
}
