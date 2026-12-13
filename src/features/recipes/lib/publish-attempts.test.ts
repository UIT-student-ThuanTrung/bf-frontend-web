import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api/client";
import { endSession, startSession } from "@/shared/auth/session";
import { token } from "@/test/inventory-fixtures";
import { beginPublish, definiteRejection, finishPublish, pendingPublish } from "@/features/recipes/lib/publish-attempts";
describe("Publish outcome without invented idempotency support", () => {
  afterEach(() => { endSession(); finishPublish("a"); finishPublish("b"); });
  it("keeps uncertain publish across view navigation; no duplicate start", () => { beginPublish("a", { lines: [] }); expect(() => beginPublish("a", { lines: [] })).toThrow(); expect(pendingPublish("a")).toEqual({ lines: [] }); });
  it("scopes owners separately and clears only resolved slot", () => { beginPublish("a", { lines: [] }); beginPublish("b", { lines: [] }); finishPublish("a"); expect(pendingPublish("a")).toBeUndefined(); expect(pendingPublish("b")).toBeDefined(); });
  it("clears pending drafts on actor/tenant/branch epoch replacement", () => { startSession(token()); beginPublish("a", { lines: [] }); startSession(token()); expect(pendingPublish("a")).toBeUndefined(); });
  it.each([408, 500, 502, 503])("HTTP%s cannot prove rejection or allow automatic POST replay", status => { expect(definiteRejection(new ApiError("Uncertain", status))).toBe(false); });
  it("transport failures and aborts stay uncertain; definitive400/403/409 do not", () => { expect(definiteRejection(new TypeError("lost"))).toBe(false); expect(definiteRejection(new DOMException("abort", "AbortError"))).toBe(false); for (const status of [400, 403, 409]) expect(definiteRejection(new ApiError("Rejected", status))).toBe(true); });
});
