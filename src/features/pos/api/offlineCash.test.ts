import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, otherId, tenantId, token } from "@/test/inventory-fixtures";
import { cashScope, pendingCash, replayCash, storeCash, type CashSale } from "./offlineCash";
import { apiClient, ApiError } from "@/shared/api/client";

vi.mock("@/shared/api/client", async importOriginal => ({
  ...await importOriginal<typeof import("@/shared/api/client")>(), apiClient: vi.fn(),
}));
vi.mock("./tickets", async importOriginal => ({
  ...await importOriginal<typeof import("./tickets")>(), orderDrawers: async () => [{ shiftId: branchB }],
}));
const signIn = (patch = {}) => startSession(token({ sub: otherId, branch_id: branchA, tenant_id: tenantId, role: "CASHIER", ...patch }));
const row: CashSale = {
  orderId: crypto.randomUUID(), shiftId: branchB, tableId: branchA, label: "T1", paid: 70000, at: Date.now(),
  createKey: crypto.randomUUID(), payKey: crypto.randomUUID(),
  lines: [{ variantId: otherId, quantity: 2, price: 35000, key: crypto.randomUUID(), name: "Coffee" }],
};
const signal = new AbortController().signal;
beforeEach(() => { signIn(); });
afterEach(() => { localStorage.clear(); endSession(); vi.resetAllMocks(); });

it("keeps unpaid sync work isolated by cashier, branch and tenant through reauthentication", () => {
  const scope = cashScope();
  storeCash(scope, row);
  expect(() => storeCash(scope, { ...row, orderId: crypto.randomUUID() })).toThrow();
  for (const patch of [{ sub: branchA }, { tenant_id: branchB }, { branch_id: otherId }]) {
    endSession(); signIn(patch);
    expect(pendingCash(cashScope())).toEqual([]);
    expect(() => pendingCash(scope)).toThrow();
  }
  endSession(); signIn();
  expect(pendingCash(scope)).toEqual([row]);
});

it("refuses altered amounts, a changed shift and an occupied table without charging", async () => {
  const scope = cashScope();
  expect(() => storeCash(scope, { ...row, paid: 1 })).toThrow();
  await expect(replayCash(scope, { ...row, shiftId: otherId }, signal)).rejects.toThrow();
  expect(apiClient).not.toHaveBeenCalled();
  storeCash(scope, row);
  vi.mocked(apiClient).mockRejectedValueOnce(new ApiError("TABLE_NOT_AVAILABLE", 409));
  await expect(replayCash(scope, row, signal)).rejects.toThrow("TABLE_NOT_AVAILABLE");
  expect(pendingCash(scope)).toEqual([row]);
  expect(apiClient).toHaveBeenCalledTimes(1);
});

it("uses identical operation IDs after a lost payment response and blocks repricing", async () => {
  const keys: string[] = [];
  const client = vi.mocked(apiClient);
  let price = 35000;
  const attempt = () => replayCash(cashScope(), row, signal);
  const id = crypto.randomUUID();
  client.mockImplementation(async (path, options) => {
    keys.push(options!.idempotencyKey!);
    const paid = path.endsWith("/pay");
    if (paid && keys.length === 3) throw new TypeError("lost");
    return { order: { ...row, tenantId, branchId: branchA, version: 1, holdsTable: true, status: paid ? "PAID" : "DRAFT",
      finalPayable: price * 2, paidTotal: paid ? row.paid : 0, balanceDue: paid ? 0 : price * 2,
      payments: paid ? [{ paymentId: otherId, amount: row.paid, status: "COMPLETED", paymentMethod: "CASH" }] : [],
      items: [{ orderItemId: id, status: "DRAFT", quantity: 2, quote: { variantId: otherId, unitPriceSnapshot: price, options: [] } }] } };
  });
  await expect(attempt()).rejects.toThrow("lost");
  await attempt();
  expect(keys).toEqual([row.createKey, row.lines[0].key, row.payKey, row.createKey, row.lines[0].key, row.payKey]);
  price = 37000;
  await expect(attempt()).rejects.toThrow(/đối soát/);
  expect(keys).toHaveLength(8);
});
