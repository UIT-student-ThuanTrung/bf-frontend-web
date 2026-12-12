import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyOwnerBranchToken, endSession, getSessionEpoch, getSessionSignal, getSessionSnapshot, registerSessionCleanup, startSession } from "@/shared/auth/session";
import { branchA, branchB, otherId, tenantId, token } from "@/test/inventory-fixtures";

describe("OWNER branch session admission", () => {
  beforeEach(() => { endSession(); startSession(token({ branch_id: branchA }), Date.now(), "Gian hàng A"); });
  afterEach(() => endSession());
  const expected = () => ({ epoch: getSessionEpoch(), subject: "actor", tenantId, branchId: branchB });
  it("đổi token chỉ sau server response, hủy old context và giữ tên tenant", () => {
    const previous = getSessionSignal(); const epoch = getSessionEpoch(); const cleanup = vi.fn(); const remove = registerSessionCleanup(cleanup);
    applyOwnerBranchToken(token({ branch_id: branchB }), expected()); remove();
    expect(previous.aborted).toBe(true); expect(getSessionEpoch()).toBe(epoch + 1); expect(cleanup).toHaveBeenCalledOnce();
    expect(getSessionSnapshot()?.claims.branchId).toBe(branchB); expect(getSessionSnapshot()?.tenantName).toBe("Gian hàng A");
    expect(getSessionSnapshot()?.refreshToken).toBeUndefined();
  });
  it.each([{ branch_id: branchA }, { tenant_id: otherId, branch_id: branchB }, { sub: "another-actor", branch_id: branchB }, { role: "MANAGER", branch_id: branchB }, { branch_id: branchB, exp: Math.floor(Date.now() / 1000) - 1 }, { branch_id: branchB, exp: Math.floor(Date.now() / 1000) + 3600 }])("từ chối token sai context/TTL %j", payload => {
    const before = getSessionSnapshot(); expect(() => applyOwnerBranchToken(token(payload), expected())).toThrow(); expect(getSessionSnapshot()).toBe(before);
  });
  it("late switch không thay thế actor hoặc tenant mới", () => {
    const old = expected(); startSession(token({ tenant_id: otherId }));
    expect(() => applyOwnerBranchToken(token({ branch_id: branchB }), old)).toThrow(); expect(getSessionSnapshot()?.claims.tenantId).toBe(otherId);
  });
  it("STAFF không nhận OWNER exchange", () => {
    startSession(token({ role: "STOREKEEPER", branch_id: branchA }));
    expect(() => applyOwnerBranchToken(token({ branch_id: branchB }), expected())).toThrow();
  });
});
