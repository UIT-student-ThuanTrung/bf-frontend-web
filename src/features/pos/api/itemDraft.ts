import { getSessionSnapshot } from "@/shared/auth/session";

// UC-03 E4: never retain a session, full order, command, notes or payment data.
type Ref = { orderId: string; shiftId: string; tableId: string | null; version: number };
type Selection = { variantId: string; options: string[]; quantity: string };
const drafts = new Map<string, Selection & { version: number }>();

function key(order: Ref) {
  const c = getSessionSnapshot()?.claims;
  if (!c?.branchId || !c.subject || !["CASHIER", "WAITER"].includes(c.role)) return;
  return JSON.stringify([c.tenantId, c.branchId, c.subject, c.role, order.shiftId, order.tableId, order.orderId]);
}

export function rememberItem(order: Ref, variantId: string, options: string[], quantity: string) {
  const id = key(order);
  if (id) drafts.set(id, { version: order.version, variantId, options: [...options], quantity });
}

// Only invoked with a server-checked ticket after authentication.
export function readItem(order: Ref) {
  const id = key(order);
  if (!id) return;
  const draft = drafts.get(id);
  if (draft && draft.version === order.version) return draft;
  if (draft && draft.version < order.version) drafts.delete(id);
}

export function clearItem(order: Ref) {
  const id = key(order);
  if (id && drafts.get(id)?.version === order.version) drafts.delete(id);
}
