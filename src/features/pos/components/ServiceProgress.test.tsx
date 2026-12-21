import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, inventoryView, json, mockInventory, token } from "@/test/inventory-fixtures";
import type { Ticket } from "../api/tickets";
import type { KitchenLine } from "../api/ready";
import { ServiceProgress } from "./ServiceProgress";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

function show(mode: KitchenLine["serviceMode"], unavailable = false, role = "WAITER") {
  startSession(token({ role, branch_id: branchA }));
  const calls: string[] = [];
  mockInventory(async url => { calls.push(url); return json({ status: "SERVED" }); });
  const order = { batches: [{}], items: ["a", "b"].map((orderItemId, i) => ({
    orderItemId, status: i ? "DRAFT" : "QUEUED", quantity: 2,
    quote: { productName: i ? "Bánh" : "Trà", unitPriceSnapshot: 10000, options: [] },
  })) } as unknown as Ticket;
  const lines = new Map<string, KitchenLine>([["a", {
    id: "ticket-line", ticketId: "t", orderItemId: "a", status: "QUEUED", serviceMode: mode, productName: "Trà",
  }]]);
  inventoryView(<ServiceProgress order={order} disabled={false} unavailable={unavailable}
    lines={lines} refresh={async () => undefined} />);
  return calls;
}

it.each(["MANUAL", "PRINTER"] as const)("confirms only the selected %s line", async mode => {
  const calls = show(mode);
  fireEvent.click(screen.getByText("Đang chuẩn bị · 2"));
  expect(screen.queryByText("2 × Bánh")).toBeNull();
  fireEvent.click(screen.getByText("Xác nhận đã xong"));
  fireEvent.click(screen.getByText("Đóng"));
  expect(calls).toHaveLength(0);
  fireEvent.click(screen.getByText("Xác nhận đã phục vụ"));
  fireEvent.click(screen.getByText("Xác nhận cả dòng"));
  await waitFor(() => expect(calls).toEqual([expect.stringContaining("/ticket-line/manual-status?target=SERVED")]));
});

it("keeps KDS lines read only", () => {
  show("KDS");
  expect(screen.queryByText("Xác nhận đã xong")).toBeNull();
});
it("does not allow stale confirmations", () => {
  show("MANUAL", true);
  expect(screen.getByText("Chưa xác minh bếp")).toBeVisible();
  expect(screen.queryByText("Xác nhận đã phục vụ")).toBeNull();
});
