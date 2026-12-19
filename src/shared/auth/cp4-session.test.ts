import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeJwtClaims } from "@/shared/auth/jwt";
import { canAccessArea, defaultRouteForRole } from "@/shared/auth/roles";
import { endSession, ensureStaffFresh, getSessionSnapshot, RefreshUnavailableError, startSession, startStaffSession } from "@/shared/auth/session";
import { token, platformToken, tenantId, otherId } from "@/test/cp4-fixtures";
describe("CP4 session boundaries", () => {
  beforeEach(() => { endSession(); vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-11T10:00:00Z")); });
  afterEach(() => { endSession(); vi.useRealTimers(); });
  it("platform profile is isolated from tenant areas", () => { const claims = decodeJwtClaims(platformToken()); expect(claims.profile).toBe("platform"); expect(canAccessArea(claims.role, "platform")).toBe(true); expect(canAccessArea(claims.role, "admin")).toBe(false); expect(canAccessArea("OWNER", "platform")).toBe(false); expect(defaultRouteForRole("SUPER_ADMIN")).toBe("/platform/tenants"); });
  it.each([{ is_support_access: true }, { purpose: "MFA_VERIFY" }, { role: "SUPER_ADMIN" }, { is_platform_admin: true }])("rejects challenge/support or mixed context %o", payload => { expect(() => decodeJwtClaims(token(payload))).toThrow(); });
  function begin() { startStaffSession(token({ role: "CASHIER", exp: Date.now() / 1000 + 20 }), "a".repeat(43), new Date(Date.now() + 3600000).toISOString()); }
  it("refresh is single-flight and rotates without extending absolute expiry", async () => { begin(); const deadline = getSessionSnapshot()?.refreshExpiresAt; const refresh = vi.fn(async () => ({ accessToken: token({ role: "CASHIER" }), refreshToken: "b".repeat(43), refreshExpiresAt: new Date(deadline ?? 0).toISOString() })); await Promise.all([ensureStaffFresh(refresh), ensureStaffFresh(refresh)]); expect(refresh).toHaveBeenCalledTimes(1); expect(getSessionSnapshot()?.refreshToken).toBe("b".repeat(43)); expect(getSessionSnapshot()?.refreshExpiresAt).toBe(deadline); });
  it("late refresh cannot restore a logged-out session", async () => { begin(); let complete: ((result: { accessToken: string; refreshToken: string; refreshExpiresAt: string }) => void) | undefined; const pending = ensureStaffFresh(() => new Promise(resolve => { complete = resolve; })); endSession(); complete?.({ accessToken: token({ role: "CASHIER" }), refreshToken: "b".repeat(43), refreshExpiresAt: new Date(Date.now() + 3600000).toISOString() }); await pending; expect(getSessionSnapshot()).toBeNull(); });
  it("foreign tenant refresh ends the session", async () => { begin(); await expect(ensureStaffFresh(async () => ({ accessToken: token({ role: "CASHIER", tenant_id: otherId }), refreshToken: "b".repeat(43), refreshExpiresAt: new Date(Date.now() + 3600000).toISOString() }))).rejects.toThrow(); expect(getSessionSnapshot()).toBeNull(); });
  it("absolute expiry prevents another refresh", async () => { begin(); vi.advanceTimersByTime(3600001); const refresh = vi.fn(); await expect(ensureStaffFresh(refresh)).rejects.toThrow(); expect(refresh).not.toHaveBeenCalled(); expect(getSessionSnapshot()).toBeNull(); });
  it("failed refresh does not keep an old token", async () => { begin(); await expect(ensureStaffFresh(async () => { throw new Error("revoked"); })).rejects.toThrow(); expect(getSessionSnapshot()).toBeNull(); });
  it("keeps the current session when refresh is temporarily unavailable", async () => {
    begin();
    const previous = getSessionSnapshot();
    await expect(ensureStaffFresh(async () => { throw new RefreshUnavailableError(); })).rejects.toThrow();
    expect(getSessionSnapshot()).toBe(previous);
  });
  it("rejects a reused refresh credential", async () => { begin(); await expect(ensureStaffFresh(async () => ({ accessToken: token({ role: "CASHIER" }), refreshToken: "a".repeat(43), refreshExpiresAt: new Date(Date.now() + 3600000).toISOString() }))).rejects.toThrow(); expect(getSessionSnapshot()).toBeNull(); });
  it("normal session switching preserves the target tenant only", () => { startSession(token()); startSession(token({ tenant_id: otherId })); expect(getSessionSnapshot()?.claims.tenantId).toBe(otherId); expect(getSessionSnapshot()?.claims.tenantId).not.toBe(tenantId); });
});
