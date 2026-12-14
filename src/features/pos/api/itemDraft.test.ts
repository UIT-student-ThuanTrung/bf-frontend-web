import { afterEach, expect, it } from "vitest";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, otherId, tenantId, token } from "@/test/inventory-fixtures";
import { clearItem, readItem, rememberItem } from "./itemDraft";

afterEach(endSession);
it("restores only the same authenticated sale and drops drafts superseded by server changes", () => {
  const sale = { orderId: otherId, shiftId: branchB, tableId: branchA, version: 7 };
  const signIn = (patch = {}) => startSession(token({ sub: otherId, branch_id: branchA, role: "WAITER", ...patch }));
  signIn();
  rememberItem(sale, branchB, [otherId], "3");
  endSession();
  expect(readItem(sale)).toBeUndefined();
  for (const patch of [{ sub: branchB }, { branch_id: branchB }, { tenant_id: branchB }, { role: "CASHIER" }]) {
    signIn(patch);
    expect(readItem(sale)).toBeUndefined();
    endSession();
  }
  signIn();
  for (const patch of [{ shiftId: tenantId }, { tableId: null }, { orderId: branchA }]) {
    expect(readItem({ ...sale, ...patch })).toBeUndefined();
  }
  expect(readItem(sale)).toEqual({ version: 7, variantId: branchB, options: [otherId], quantity: "3" });
  expect(readItem({ ...sale, version: 8 })).toBeUndefined();
  expect(readItem(sale)).toBeUndefined();
  rememberItem(sale, branchA, [], "1");
  clearItem(sale);
  expect(readItem(sale)).toBeUndefined();
});
