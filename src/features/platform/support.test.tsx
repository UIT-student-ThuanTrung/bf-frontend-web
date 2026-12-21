import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { endSession, getSessionSnapshot, startSession } from "@/shared/auth/session";
import { AppProviders } from "@/app/providers";
import { MemoryRouter, Route, Routes } from "react-router";
import { TenantDetailPage } from "./pages/TenantDetailPage";
import { pageOf, otherId, platformToken, response, tenant, tenantId } from "@/test/cp4-fixtures";
import { grantSupport, type SupportView } from "./api/platform-api";
import { SupportPanel } from "./components/SupportPanel";

describe("US58 delegated tenant detail", () => {
  beforeEach(() => startSession(platformToken()));
  afterEach(() => { cleanup(); vi.restoreAllMocks(); endSession(); vi.unstubAllGlobals(); vi.useRealTimers(); });
  async function issue(id = tenantId) {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(response({
      sessionId: "grant", tenantId: id, ticketNumber: "ticket", accessToken: "test-delegated",
      expiresAt: new Date(Date.now() + 900000).toISOString(),
    }, 201));
    vi.stubGlobal("fetch", fetch);
    const grants: SupportView[] = [];
    await grantSupport(tenantId, { ticketNumber: "ticket", consentBasis: "test", reason: "test",
      consentVerified: true }, value => grants.push(value));
    return { fetch, view: grants[0] };
  }
  it("explicit read uses only the delegated bearer and no ambient credentials", async () => {
    const { fetch, view } = await issue();
    fetch.mockResolvedValueOnce(response(tenant));
    const close = vi.fn();
    render(<SupportPanel view={view} close={close} />);
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Mở thông tin hỗ trợ"));
    expect(await screen.findByText("example@example.invalid")).toBeVisible();
    const [url, init] = fetch.mock.calls[1];
    expect(String(url)).toMatch(new RegExp("/api/v1/platform/tenants/" + tenantId + "$"));
    expect(init).toMatchObject({ credentials: "omit", cache: "no-store", redirect: "error", method: "GET" });
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-delegated");
    expect(document.body.textContent).not.toContain("test-delegated");
    fireEvent.click(screen.getByText("Thoát hỗ trợ"));
    expect(close).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it.each([401, 403])("closes on %i without platform retry or logout", async status => {
    const { fetch, view } = await issue();
    const close = vi.fn();
    fetch.mockResolvedValueOnce(response({}, status));
    render(<SupportPanel view={view} close={close} />);
    fireEvent.click(screen.getByText("Mở thông tin hỗ trợ"));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(getSessionSnapshot()?.claims.profile).toBe("platform");
  });
  it("opens only after consent and removes delegated contact on revoke", async () => {
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function(this: HTMLDialogElement) {
      this.removeAttribute("open");
    });
    const grant = { sessionId: "s1", tenantId, ticketNumber: "T1", accessToken: "sample",
      expiresAt: new Date(Date.now() + 900000).toISOString() };
    let revoked = false;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/support-access")) return response(grant, 201);
      if (init?.method === "DELETE") { revoked = true; return response(null); }
      if (url.includes("support-sessions")) return response(pageOf([{
        id: grant.sessionId, tenantId, adminUsername: "qa.operator", ticketNumber: "T1", isActive: !revoked, expiresAt: grant.expiresAt,
        revokedAt: revoked ? new Date().toISOString() : undefined,
      }]));
      if (new Headers(init?.headers).get("Authorization") === "Bearer sample")
        return response({ ...tenant, ownerEmail: "delegated@example.invalid" });
      return response(tenant);
    }));
    render(<AppProviders><MemoryRouter initialEntries={["/platform/tenants/" + tenantId]}>
      <Routes><Route path="/platform/tenants/:tenantId" element={<TenantDetailPage />} /></Routes>
    </MemoryRouter></AppProviders>);
    fireEvent.click(await screen.findByRole("button", { name: "Cấp phiên hỗ trợ" }));
    for (const [name, value] of [["Lý do", "test"], ["Mã yêu cầu", "T1"], ["Căn cứ chủ quán đã chấp thuận", "test"]])
      fireEvent.change(screen.getByLabelText(name), { target: { value } });
    const confirm = screen.getByRole("button", { name: "Xác nhận" });
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(confirm);
    const open = await screen.findByText("Mở thông tin hỗ trợ");
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent?.startsWith(`Gian hàng ${tenant.tenantName} (${tenant.tenantCode}) · Hết hạn`) === true)).toBeVisible();
    fireEvent.click(open);
    expect(await screen.findByText("delegated@example.invalid")).toBeVisible();
    fireEvent.click(await screen.findByRole("button", { name: "Thu hồi phiên" }));
    expect(screen.getByText(/Người cấp qa.operator · Hết hạn/)).toBeVisible();
    expect(screen.getByText("Đối chiếu mã phiên")).toBeVisible();
    expect(revoked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận thu hồi" }));
    await screen.findByText("Máy chủ đã xác nhận thu hồi phiên.");
    expect(screen.queryByText("delegated@example.invalid")).not.toBeInTheDocument();
    expect(getSessionSnapshot()?.claims.profile).toBe("platform");
  });
  it("denies a foreign grant", async () => {
    await expect(issue(otherId)).rejects.toThrow();
  });
  it("rejects a foreign response", async () => {
    const { fetch, view } = await issue();
    fetch.mockResolvedValueOnce(response({ ...tenant, id: otherId }));
    await expect(view.read(new AbortController().signal)).rejects.toThrow();
  });
  it("drops late results across platform sessions", async () => {
    const { fetch, view } = await issue();
    fetch.mockImplementationOnce(async () => { endSession(); startSession(platformToken()); return response(tenant); });
    await expect(view.read(new AbortController().signal)).rejects.toThrow();
    await expect(view.read(new AbortController().signal)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("closes on expiry without polling unopened data", async () => {
    vi.useFakeTimers();
    const { fetch, view } = await issue();
    const close = vi.fn();
    render(<SupportPanel view={view} close={close} />);
    await act(() => vi.advanceTimersByTimeAsync(900001));
    expect(close).toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
