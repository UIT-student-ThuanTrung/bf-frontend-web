import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, ingredientId, inventoryView, json, mockInventory, otherId, receiptId, tenantId, token } from "@/test/inventory-fixtures";
import { lineProgress } from "../api/ready";
import { WaiterReady } from "./WaiterReady";

const realtime = vi.hoisted(() => ({
  connect: vi.fn<(options: import("@/shared/realtime/stomp-client").StompConnectionOptions) => void>(), subscribe: vi.fn(), deactivate: vi.fn(),
}));
vi.mock("@/shared/realtime/stomp-client", () => ({
  createStompClient: (options: import("@/shared/realtime/stomp-client").StompConnectionOptions) => {
    realtime.connect(options);
    return { activate: vi.fn(), deactivate: realtime.deactivate, subscribe: realtime.subscribe };
  },
}));

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

// MOCK: scoped Order and Kitchen reads for the current table, including transferred lines.
function setup(role = "WAITER", shiftId = receiptId) {
  startSession(token({ role, branch_id: branchA, sub: otherId }));
  const table = { id: ingredientId, tableName: "Bàn mới", areaName: "Sảnh", areaId: otherId, tableCode: "A01", tenantId, branchId: branchA,
    capacity: 4, status: "OCCUPIED" as const, currentOrderId: branchB, currentAmount: 0 };
  const scope = { tenantId, branchId: branchA, orderType: "DINE_IN" };
  const order = { ...scope, shiftId, orderId: branchB, holdsTable: true, tableId: ingredientId,
    items: [otherId, receiptId].map(orderItemId => ({ orderItemId, status: "QUEUED" })),
    batches: [{ batchId: branchA, parts: [otherId, receiptId].map(orderItemId => ({ ticketId: receiptId, orderItemId })) }] };
  const ticket = { ...scope, id: receiptId, orderId: otherId, batchId: branchA, status: "IN_PROGRESS",
    items: [otherId, receiptId].map(orderItemId => ({ ticketId: receiptId, orderItemId,
      productName: orderItemId === otherId ? "Trà" : "Cà phê", status: "IN_PROGRESS" })) };
  const fetcher = mockInventory(async url => {
    const path = new URL(url).pathname;
    if (path.endsWith("/order-counters")) return json([{ shiftId: receiptId, label: "Quầy A" }]);
    if (path === "/api/v1/orders/" + branchB) return json(order);
    if (path === "/api/v1/kitchen/tickets/" + receiptId) return json(ticket);
    throw new Error("Unexpected request");
  });
  const open = vi.fn();
  inventoryView(<WaiterReady shift={receiptId} tables={[table]} open={open} />);
  return { open, ticket, table, order, fetcher };
}

it("reads confirmed lines on push, keeps the same notice on reconnect and opens the current billing table", async () => {
  const { open, ticket, table, fetcher } = setup();
  const connection = realtime.connect.mock.calls.at(-1)?.[0];
  if (!connection) throw new Error("Missing subscription");
  expect(connection.channel).toBe("kitchen");
  const ticketReads = () => fetcher.mock.calls.filter(([url]) => url.endsWith("/tickets/" + receiptId)).length;
  await waitFor(() => expect(ticketReads()).toBe(1));
  connection.onConnect?.();
  expect(realtime.subscribe).toHaveBeenCalledWith("/topic/tenants/" + tenantId + "/branches/" + branchA + "/kitchen/refresh", expect.any(Function));
  await waitFor(() => expect(ticketReads()).toBe(2));
  expect(screen.queryByRole("button")).toBeNull();
  ticket.items[0]!.status = "DONE";
  const refresh = realtime.subscribe.mock.calls[0]?.[1];
  refresh({ body: "forged-ready" });
  refresh();
  const button = await screen.findByRole("button", { name: "Bàn mới · Trà · Cần phục vụ" });
  expect(screen.getAllByRole("button")).toHaveLength(1);
  const reads = ticketReads();
  connection.onConnect?.();
  await waitFor(() => expect(ticketReads()).toBeGreaterThan(reads));
  expect(screen.getByRole("button")).toBe(button);
  fireEvent.click(button);
  expect(open).toHaveBeenCalledWith(table);
  ticket.items[0]!.status = "SERVED";
  connection.onConnect?.();
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
});

it("does not read kitchen tickets for a cashier", () => {
  const { fetcher } = setup("CASHIER");
  expect(realtime.connect).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});

it("removes a previously ready line on a foreign branch response", async () => {
  const { ticket } = setup();
  ticket.items[0]!.status = "DONE";
  await screen.findByRole("button");
  ticket.branchId = branchB;
  realtime.connect.mock.calls.at(-1)?.[0].onConnect?.();
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
});

it("never reads production tickets of another counter", async () => {
  const { fetcher } = setup("WAITER", branchA);
  await waitFor(() => expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(2));
  expect(fetcher.mock.calls.some(([url]) => url.includes("/kitchen/tickets/"))).toBe(false);
  expect(screen.queryByRole("button")).toBeNull();
});

it("does not reuse the source table notice after moving the line away", async () => {
  const { ticket, order } = setup();
  ticket.items[0]!.status = "DONE";
  await screen.findByRole("button");
  order.items.shift();
  realtime.connect.mock.calls.at(-1)?.[0].onConnect?.();
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
});

it("shows kitchen progress only for a matching branch, sale, batch and line", () => {
  const part = { ticketId: otherId, orderItemId: ingredientId };
  const sale = { tenantId, branchId: branchA, orderId: receiptId, batches: [{ batchId: branchB, parts: [part] }] };
  const row = { ...sale, id: otherId, batchId: branchB, orderType: "DINE_IN", status: "SERVED",
    items: [{ ...part, productName: "Bánh", status: "SERVED" }] };
  expect(lineProgress(sale, [row]).get(ingredientId)).toBe("SERVED");
  expect(lineProgress(sale, [{ ...row, batchId: tenantId }]).size).toBe(0);
  expect(lineProgress(sale, [row, row]).size).toBe(0);
  expect(() => lineProgress(sale, [{ ...row, tenantId: otherId }])).toThrow();
  expect(() => lineProgress(sale, [{ ...row, branchId: branchB }])).toThrow();
  expect(() => lineProgress(sale, [{ ...row, orderId: otherId }])).toThrow();
});
