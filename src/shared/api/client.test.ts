import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient, setBeforeAuth, setUnauthorizedHandler } from "@/shared/api/client";
import { endSession, startSession } from "@/shared/auth/session";
import { response, token, tenantId, otherId } from "@/test/cp4-fixtures";
describe("CP4 API admission", () => {
  beforeEach(() => { endSession(); setBeforeAuth(null); setUnauthorizedHandler(null); });
  afterEach(() => { endSession(); setBeforeAuth(null); setUnauthorizedHandler(null); vi.unstubAllGlobals(); });
  it("401 is not replayed and invokes current-session teardown once", async () => { startSession(token()); const fetch = vi.fn(async () => response(null, 401)); vi.stubGlobal("fetch", fetch); const unauthorized = vi.fn(() => endSession()); setUnauthorizedHandler(unauthorized); await expect(apiClient("/api/v1/platform/tenants")).rejects.toMatchObject({ status: 401 }); expect(fetch).toHaveBeenCalledTimes(1); expect(unauthorized).toHaveBeenCalledTimes(1); });
  it("authenticated calls omit tenant headers", async () => { startSession(token()); const fetch = vi.fn<(url: string, options?: RequestInit) => Promise<Response>>(async () => response({ ok: true })); vi.stubGlobal("fetch", fetch); await apiClient("/api/v1/auth/switch-tenant", { method: "POST", body: { tenantId: otherId } }); const options: RequestInit | undefined = fetch.mock.calls[0]?.[1]; expect(new Headers(options?.headers).has("X-Tenant-Id")).toBe(false); });
  it("public PIN calls use tenant header without Authorization", async () => { const fetch = vi.fn<(url: string, options?: RequestInit) => Promise<Response>>(async () => response({})); vi.stubGlobal("fetch", fetch); await apiClient("/api/v1/auth/staffs/login", { method: "POST", skipAuth: true, tenantId }); const options = fetch.mock.calls[0]?.[1]; expect(new Headers(options?.headers).get("X-Tenant-Id")).toBe(tenantId); expect(new Headers(options?.headers).has("Authorization")).toBe(false); });
  it("late response from tenantA cannot be consumed by tenantB", async () => { startSession(token()); let complete: ((response: Response) => void) | undefined; vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { complete = resolve; }))); const pending = apiClient("/api/v1/platform/tenants"); await Promise.resolve(); startSession(token({ tenant_id: otherId })); complete?.(response({ tenantId })); await expect(pending).rejects.toMatchObject({ name: "AbortError" }); });
  it("explicit false envelope cannot be mistaken for success", async () => { vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: false, data: {} })))); await expect(apiClient("/api/v1/auth/login", { skipAuth: true })).rejects.toThrow(); });
});

it("keeps support references but hides internal details and never retries a write", async () => {
  const fetch = vi.fn(async () => Response.json({ message: "SQLException", requestId: "qa-id" }, { status: 503 }));
  vi.stubGlobal("fetch", fetch);
  try {
    await expect(apiClient("/api/v1/example", { method: "POST", skipAuth: true }))
      .rejects.toMatchObject({ message: expect.stringContaining("trạng thái giao dịch"), requestId: "qa-id" });
    expect(fetch).toHaveBeenCalledTimes(1);
    await expect(apiClient("/api/v1/example", { skipAuth: true }))
      .rejects.toMatchObject({ message: expect.stringContaining("tải lại") });
  } finally { vi.unstubAllGlobals(); }
});
