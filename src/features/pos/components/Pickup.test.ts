import { expect, it } from "vitest";
import { ticketLocation } from "../../kds/api/kds-api";
import { pickupState } from "./Pickup";

// MOCK: Order and Kitchen service reads from the canonical schemas.
const id = () => crypto.randomUUID();
const row = { orderId: id(), queueNo: "006" };
const ctx = { ...row, tenantId: id(), branchId: id(), orderType: "TAKEAWAY" };
const items = [id(),id()].map(orderItemId => ({ orderItemId, status: "DONE" }));
const batches = items.map(item => ({ batchId: id(), parts: [{ ticketId: id(), orderItemId: item.orderItemId }] }));
const sale = { ...ctx, items, batches, holdsTable: false, tableId: null, status: "PAID" };
const tickets = batches.map((b,i) => ({ ...ctx, id: b.parts[0].ticketId, batchId: b.batchId, status: "READY", items: [items[i]] }));
const state = (rows: unknown, order = sale) => pickupState(row, ctx.tenantId, ctx.branchId, order, rows);
it("preserves the server number and never falls back to a table on takeaway", () => {
  expect(ticketLocation({ orderType: "TAKEAWAY", queueNo: "006" })).toBe("Mang đi #006");
  expect(ticketLocation({ orderType: "TAKEAWAY", tableName: "Bàn A" })).toBe("Mang đi");
  expect(ticketLocation({ orderType: "DINE_IN", tableName: "Bàn A" })).toBe("Bàn A");
});
it("needs all matching kitchen batches, even after full prepayment", () => {
  expect(state([])).not.toContain("Gọi");
  expect(state(tickets.slice(1))).not.toContain("Gọi");
  expect(state(tickets)).toContain("Gọi #006");
  expect(state(tickets, { ...sale, items: [...items, { orderItemId: id(), status: "DRAFT" }] })).not.toContain("Gọi");
});
it.each(["tenantId", "branchId", "orderId", "batchId", "id", "queueNo"])("rejects mismatched %s", key => {
  expect(state([{ ...tickets[0], [key]: id() }, tickets[1]])).not.toContain("Gọi");
});
it("does not call cancelled, served or undone tickets", () => {
  for (const status of ["CANCELLED","SERVED","IN_PROGRESS"]) {
    expect(state(tickets.map(t => ({ ...t, status })))).not.toContain("Gọi");
  }
});
