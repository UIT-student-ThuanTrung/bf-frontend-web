import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchContext, failure, json, mockInventory, token } from "@/test/inventory-fixtures";
import { branches, selectBranch } from "./branch-api";

const unavailable = () => failure("Access authority unavailable", 503);
beforeEach(() => { startSession(token({ role: "OWNER", branch_id: branchA })); });
afterEach(() => { endSession(); vi.unstubAllGlobals(); });

it("recovers the first branch read once without changing branch", async () => {
  const calls = mockInventory(async () => json(branchContext()));
  calls.mockResolvedValueOnce(unavailable());
  expect((await branches(new AbortController().signal)).currentBranchId).toBe(branchA);
  expect(calls).toHaveBeenCalledTimes(2);
});
it("surfaces persistent failure after the second read", async () => {
  const calls = mockInventory(async () => unavailable());
  await expect(branches(new AbortController().signal)).rejects.toMatchObject({ status: 503 });
  expect(calls).toHaveBeenCalledTimes(2);
});
it.each([403, 401, 500, 503])("does not retry other errors (%s)", async status => {
  const calls = mockInventory(async () => failure("Other", status));
  await expect(branches(new AbortController().signal)).rejects.toMatchObject({ status });
  expect(calls).toHaveBeenCalledTimes(1);
});
it.each(["cancel", "logout"])("does not repeat after %s", async mode => {
  const calls = mockInventory(async () => unavailable());
  const controller = new AbortController();
  const pending = branches(controller.signal);
  await new Promise(resolve => setTimeout(resolve, 30));
  if (mode === "cancel") controller.abort();
  else endSession();
  await expect(pending).rejects.toBeDefined();
  expect(calls).toHaveBeenCalledTimes(1);
});
it("never repeats a branch switch", async () => {
  const calls = mockInventory(async () => unavailable());
  await expect(selectBranch(branchA, new AbortController().signal)).rejects.toMatchObject({ status: 503 });
  expect(calls).toHaveBeenCalledTimes(1);
});
