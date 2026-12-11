
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { getDeviceConfig, saveDeviceConfig } from "@/shared/device/device-config";
import { endSession, getSessionNotice, getSessionSnapshot, startSession } from "@/shared/auth/session";
import { useLogout } from "@/shared/auth/useLogout";
import { otherId, response, tenantId, token, view } from "@/test/cp4-fixtures";
describe("CP4 session lifecycle integration", () => {
  beforeEach(() => { endSession(); localStorage.clear(); });
  afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
  it("context switch clears remote query cache while retaining device metadata", () => { startSession(token()); saveDeviceConfig({ tenantId, tenantCode: "test", tenantName: "Test" }); let client: QueryClient | undefined; function Probe() { client = useQueryClient(); return <p>Ready</p>; } view(<Probe />, "/probe"); client?.setQueryData(["tenant", tenantId], { privateValue: "tenantA" }); act(() => { startSession(token({ tenant_id: otherId })); }); expect(client?.getQueryData(["tenant", tenantId])).toBeUndefined(); expect(getDeviceConfig()?.tenantId).toBe(tenantId); });
  it("logout 503 closes local context but never claims server revocation", async () => { startSession(token()); saveDeviceConfig({ tenantId, tenantCode: "test", tenantName: "Test" }); const fetch = vi.fn(async () => response(null, 503)); vi.stubGlobal("fetch", fetch); function Exit() { const { logout, pending } = useLogout("/login"); return <button disabled={pending} onClick={() => void logout()}>Exit</button>; } view(<Exit />, "/exit"); fireEvent.click(screen.getByRole("button", { name: "Exit" })); await waitFor(() => expect(getSessionSnapshot()).toBeNull()); expect(getSessionNotice()).toContain("chưa xác nhận thu hồi"); expect(getDeviceConfig()?.tenantId).toBe(tenantId); expect(fetch).toHaveBeenCalledTimes(1); });
});
