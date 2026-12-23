import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
import { RequireRole } from "@/shared/auth/RequireRole";
import { endSession, getSessionSnapshot, isBootstrapBlocked, setSessionNotice, startSession } from "@/shared/auth/session";
import { getDeviceConfig, saveDeviceConfig } from "@/shared/device/device-config";
import { OwnerMfaProfile } from "@/features/auth/components/OwnerMfaProfile";
import { env } from "@/shared/config/env";
import { OwnerLoginPage } from "@/features/auth/pages/OwnerLoginPage";
import { DeviceLoginPage } from "@/features/auth/pages/DeviceLoginPage";
import { DeviceSetupPage } from "@/features/auth/pages/DeviceSetupPage";
import { RecoveryPage } from "@/features/auth/pages/RecoveryPage";
import { otherId, ownerResult, response, staffResult, tenantId, tenantSummary, token, view } from "@/test/cp4-fixtures";
const password = ["Example", "1!"].join("");
function ownerForm() { fireEvent.change(screen.getByLabelText("Email"), { target: { value: "owner@example.invalid" } }); fireEvent.change(screen.getByLabelText("Mật khẩu"), { target: { value: password } }); fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" })); }
describe("CP4 approved auth screens", () => {
  beforeEach(() => { endSession(); setSessionNotice(""); localStorage.clear(); });
  afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it("single-tenant OWNER reaches Admin after validated response", async () => { vi.stubGlobal("fetch", vi.fn(async () => response(ownerResult()))); view(<OwnerLoginPage />); ownerForm(); expect(await screen.findByText("Admin sẵn sàng")).toBeInTheDocument(); expect(getSessionSnapshot()?.claims.role).toBe("OWNER"); });
  it("zero available tenants stays logged out", async () => { vi.stubGlobal("fetch", vi.fn(async () => response({ ...ownerResult(), availableTenants: [] }))); view(<OwnerLoginPage />); ownerForm(); expect(await screen.findByText(/Không có gian hàng khả dụng/)).toBeInTheDocument(); expect(getSessionSnapshot()).toBeNull(); });
  it("multiple tenants require the inline choice", async () => { vi.stubGlobal("fetch", vi.fn(async () => response({ ...ownerResult(), availableTenants: [tenantSummary, { ...tenantSummary, id: "second" }] }))); view(<OwnerLoginPage />); ownerForm(); expect(await screen.findByLabelText("Gian hàng làm việc")).toBeInTheDocument(); expect(screen.queryByText("Admin sẵn sàng")).not.toBeInTheDocument(); fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" })); expect(await screen.findByText("Admin sẵn sàng")).toBeInTheDocument(); });
  it("temporary lock feedback clears the password", async () => { vi.stubGlobal("fetch", vi.fn(async () => response(null, 401))); view(<OwnerLoginPage />); ownerForm(); expect(await screen.findByRole("alert")).toBeInTheDocument(); expect(screen.getByLabelText("Mật khẩu")).toHaveValue(""); });
  it("device resolve requires explicit name confirmation before persistence", async () => { vi.stubGlobal("fetch", vi.fn(async () => response({ tenantId, tenantCode: "demo-tenant", tenantName: "Quán thử", status: "ACTIVE" }))); view(<DeviceSetupPage />, "/setup-test"); fireEvent.change(screen.getByLabelText("Mã gian hàng"), { target: { value: "demo-tenant" } }); fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" })); expect(await screen.findByText("Quán thử")).toBeInTheDocument(); expect(getDeviceConfig()).toBeNull(); fireEvent.click(screen.getByRole("button", { name: "Xác nhận gian hàng" })); await waitFor(() => expect(getDeviceConfig()?.tenantId).toBe(tenantId)); });
  it("invalid device code never calls the API", async () => { const fetch = vi.fn(); vi.stubGlobal("fetch", fetch); view(<DeviceSetupPage />, "/setup-test"); fireEvent.change(screen.getByLabelText("Mã gian hàng"), { target: { value: "!" } }); fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" })); expect(await screen.findByRole("alert")).toBeInTheDocument(); expect(fetch).not.toHaveBeenCalled(); });
  it("active session cannot switch device tenant", () => { startSession(token()); const fetch = vi.fn(); vi.stubGlobal("fetch", fetch); view(<DeviceSetupPage />, "/setup-test"); expect(screen.getByText(/đăng xuất trước khi đổi gian hàng/)).toBeInTheDocument(); expect(fetch).not.toHaveBeenCalled(); });
  function device() { saveDeviceConfig({ tenantId, tenantCode: "demo-tenant", tenantName: "Quán thử" }); }
  function pinForm() { fireEvent.change(screen.getByLabelText("Tên đăng nhập"), { target: { value: "cashier" } }); fireEvent.change(screen.getByLabelText("Mã PIN"), { target: { value: "1234" } }); fireEvent.click(screen.getByRole("button", { name: "Đăng nhập ca" })); }
  it("valid staff response creates a refresh session and retains device context", async () => { device(); vi.stubGlobal("fetch", vi.fn(async () => response(staffResult()))); view(<DeviceLoginPage />, "/pin-test"); pinForm(); expect(await screen.findByText("Ca POS sẵn sàng")).toBeInTheDocument(); expect(getSessionSnapshot()?.refreshToken).toBeTruthy(); expect(getDeviceConfig()?.tenantId).toBe(tenantId); expect(localStorage.length).toBe(1); });
  it("PIN clears on server failure", async () => { device(); vi.stubGlobal("fetch", vi.fn(async () => response(null, 401))); view(<DeviceLoginPage />, "/pin-test"); pinForm(); expect(await screen.findByRole("alert")).toBeInTheDocument(); expect(screen.getByLabelText("Mã PIN")).toHaveValue(""); expect(getSessionSnapshot()).toBeNull(); });
  it("foreign staff response never starts a session", async () => { device(); vi.stubGlobal("fetch", vi.fn(async () => response({ ...staffResult(), tenantId: "foreign" }))); view(<DeviceLoginPage />, "/pin-test"); pinForm(); expect(await screen.findByRole("alert")).toBeInTheDocument(); expect(getSessionSnapshot()).toBeNull(); });
  it.each([["KITCHEN", "/kds/kitchen"], ["WAITER", "/pos/tables"], ["STOREKEEPER", "/warehouse"], ["CASHIER", "/pos/shift"]] as const)("routes fresh %s login by verified role despite a different area", async (role, path) => {
    device();
    vi.stubGlobal("fetch", vi.fn(async () => response({ ...staffResult(), accessToken: token({ role }), roleCode: role })));
    render(<AppProviders><MemoryRouter initialEntries={["/device/login?area=" + (role === "KITCHEN" ? "pos" : "kds")]}><Routes>
      <Route path="/device/login" element={<DeviceLoginPage />} />
      <Route path={path} element={<p>Đúng khu vực</p>} />
    </Routes></MemoryRouter></AppProviders>);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    pinForm();
    expect(await screen.findByText("Đúng khu vực")).toBeInTheDocument();
    expect(getSessionSnapshot()?.claims.role).toBe(role);
  });
  it("offers four destinations within the manager session and preserves it on cancelled logout", async () => {
    device();
    startSession(token({ role: "MANAGER" }));
    vi.stubGlobal("fetch", vi.fn(async () => response({ branches: [] })));
    render(<AppProviders><MemoryRouter initialEntries={["/device/login?area=kds"]}><DeviceLoginPage /></MemoryRouter></AppProviders>);
    for (const [name, path] of Object.entries({ "Quản trị cửa hàng": "/admin/dashboard", "Bán hàng POS": "/pos/tables", "Bếp / Bar": "/kds/kitchen", "Kho": "/admin/stock" })) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", path);
    }
    fireEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    fireEvent.click(screen.getByRole("button", { name: "Ở lại" }));
    expect(getSessionSnapshot()?.claims.role).toBe("MANAGER");
  });
  it("keeps the kitchen destination through an explicit staff switch and requires kitchen credentials", async () => {
    device();
    startSession(token({ role: "CASHIER" }));
    const kitchen = { ...staffResult(), accessToken: token({ role: "KITCHEN" }), roleCode: "KITCHEN" };
    const fetch = vi.fn(async (url: string) => url.endsWith("/logout") ? response(null, 503) : response(kitchen));
    vi.stubGlobal("fetch", fetch);
    render(<AppProviders><MemoryRouter initialEntries={["/kds/kitchen"]}><Routes>
      <Route path="/kds/kitchen" element={<RequireRole area="kds"><p>KDS sẵn sàng</p></RequireRole>} />
      <Route path="/device/login" element={<DeviceLoginPage />} />
      <Route path="/pos/shift" element={<p>Ca POS sẵn sàng</p>} />
    </Routes></MemoryRouter></AppProviders>);

    expect(await screen.findByText(/Bạn đang dùng phiên Thu ngân/)).toBeInTheDocument();
    expect(screen.queryByText("Ca POS sẵn sàng")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Đổi nhân viên" }));
    expect(getSessionSnapshot()).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đăng xuất" }));
    expect(await screen.findByText("Đăng nhập nhân viên")).toBeInTheDocument();
    expect(getSessionSnapshot()).toBeNull();
    expect(isBootstrapBlocked()).toBe(true);
    pinForm();
    expect(await screen.findByText("KDS sẵn sàng")).toBeInTheDocument();
    expect(getSessionSnapshot()?.claims.role).toBe("KITCHEN");
    expect(fetch.mock.calls.some(([url]) => url.endsWith("/refresh"))).toBe(false);
  });
  it("forgot flow uses a generic result", async () => { vi.stubGlobal("fetch", vi.fn(async () => response(null))); view(<RecoveryPage />, "/forgot-password"); fireEvent.change(screen.getByLabelText("Email"), { target: { value: "example@example.invalid" } }); fireEvent.click(screen.getByRole("button", { name: "Gửi liên kết" })); expect(await screen.findByText(/Nếu thông tin phù hợp/)).toBeInTheDocument(); });
  it("reset validates memory token, removes URL token and never persists it", async () => { const replace = vi.spyOn(window.history, "replaceState"); vi.stubGlobal("fetch", vi.fn(async () => response({ valid: true }))); view(<RecoveryPage />, "/reset-password?token=synthetic-recovery-proof"); expect(await screen.findByLabelText("Mật khẩu mới")).toBeInTheDocument(); expect(replace.mock.calls[0]?.slice(1)).toEqual(["", "/reset-password"]); expect(localStorage.length).toBe(0); expect(sessionStorage.length).toBe(0); });
  it("reload without token gives an explicit reopen-email action", () => { view(<RecoveryPage />, "/reset-password"); expect(screen.getByRole("alert")).toHaveTextContent(/mở lại liên kết trong email/); expect(screen.queryByLabelText("Mật khẩu mới")).not.toBeInTheDocument(); });
  it("invalid or used reset token never opens the password form", async () => { vi.stubGlobal("fetch", vi.fn(async () => response({ valid: false }))); view(<RecoveryPage />, "/reset-password?token=used-proof"); expect(await screen.findByText(/đã hết hạn hoặc đã sử dụng/)).toBeInTheDocument(); expect(screen.queryByLabelText("Mật khẩu mới")).not.toBeInTheDocument(); });
});

describe("CP4 recovery and tenant-switch regressions", () => {
  beforeEach(() => { endSession(); setSessionNotice(""); });
  afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
  it("failed owner switch retains the working tenant", async () => { vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/login") ? response({ ...ownerResult(), availableTenants: [tenantSummary, { ...tenantSummary, id: otherId, tenantName: "Second tenant" }] }) : response(null, 503))); view(<OwnerLoginPage />); ownerForm(); fireEvent.change(await screen.findByLabelText("Gian hàng làm việc"), { target: { value: otherId } }); fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" })); await screen.findByRole("alert"); expect(getSessionSnapshot()?.claims.tenantId).toBe(tenantId); expect(screen.queryByText("Admin sẵn sàng")).not.toBeInTheDocument(); });
  it("password mismatch blocks reset and gives field-associated feedback", async () => { const fetch = vi.fn(async () => response({ valid: true })); vi.stubGlobal("fetch", fetch); view(<RecoveryPage />, "/reset-password?token=synthetic-proof"); fireEvent.change(await screen.findByLabelText("Mật khẩu mới"), { target: { value: password } }); fireEvent.change(screen.getByLabelText("Nhập lại mật khẩu"), { target: { value: "Mismatch1!" } }); fireEvent.click(screen.getByRole("button", { name: "Đặt lại mật khẩu" })); expect(await screen.findByRole("alert")).toHaveTextContent(/chưa khớp/); expect(screen.getByLabelText("Nhập lại mật khẩu")).toHaveAttribute("aria-invalid", "true"); expect(fetch).toHaveBeenCalledTimes(1); });
  it("successful reset clears the old session and offers fresh login", async () => { startSession(token()); vi.stubGlobal("fetch", vi.fn(async (url: string) => response(url.includes("/validate?") ? { valid: true } : null))); view(<RecoveryPage />, "/reset-password?token=synthetic-proof"); fireEvent.change(await screen.findByLabelText("Mật khẩu mới"), { target: { value: password } }); fireEvent.change(screen.getByLabelText("Nhập lại mật khẩu"), { target: { value: password } }); fireEvent.click(screen.getByRole("button", { name: "Đặt lại mật khẩu" })); expect(await screen.findByText(/Đã đặt lại mật khẩu/)).toBeInTheDocument(); expect(getSessionSnapshot()).toBeNull(); expect(screen.queryByLabelText("Mật khẩu mới")).not.toBeInTheDocument(); });
});

it("leaving login aborts a late response before it can create a session", async () => {
  endSession(); let finish: ((value: Response) => void) | undefined;
  const fetch = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })); vi.stubGlobal("fetch", fetch);
  const rendered = view(<OwnerLoginPage />); ownerForm(); await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1)); rendered.unmount();
  await act(async () => { finish?.(response(ownerResult())); }); expect(getSessionSnapshot()).toBeNull(); vi.unstubAllGlobals();
});

describe("OWNER P2 TOTP", () => {
  const expiresAt = () => new Date(Date.now() + 60_000).toISOString();
  const challenge = () => ({ status: "MFA_REQUIRED", challengeToken: "fixture-login-proof", expiresAt: expiresAt() });

  beforeEach(() => {
    env.VITE_OWNER_MFA_ENABLED = "true";
    endSession();
    setSessionNotice("");
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    endSession();
    vi.unstubAllGlobals();
    env.VITE_OWNER_MFA_ENABLED = "false";
  });

  function enterTotp() {
    fireEvent.change(screen.getByLabelText("Mã xác thực"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
  }

  it("only starts a session after TOTP verification and keeps tenant selection", async () => {
    const fetch = vi.fn(async (url: string) => url.endsWith("/login") ? response(challenge())
      : response({ ...ownerResult(), availableTenants: [tenantSummary, { ...tenantSummary, id: otherId }] }));
    vi.stubGlobal("fetch", fetch);
    view(<OwnerLoginPage />);
    ownerForm();
    expect(await screen.findByLabelText("Mã xác thực")).toBeInTheDocument();
    expect(getSessionSnapshot()).toBeNull();
    expect(screen.queryByLabelText("Mật khẩu")).not.toBeInTheDocument();
    enterTotp();
    expect(await screen.findByLabelText("Gian hàng làm việc")).toBeInTheDocument();
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      "/api/v1/auth/owner-mfa/login", "/api/v1/auth/owner-mfa/verify",
    ]);
    expect(getSessionSnapshot()?.claims.role).toBe("OWNER");
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it("never treats a challenge response as an authenticated session", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ ...ownerResult(), ...challenge() })));
    view(<OwnerLoginPage />);
    ownerForm();
    expect(await screen.findByLabelText("Mã xác thực")).toBeInTheDocument();
    expect(getSessionSnapshot()).toBeNull();
  });

  it("allows retry or cancel after a verification failure without creating a session", async () => {
    const fetch = vi.fn(async (url: string) => url.endsWith("/login") ? response(challenge()) : response(null, 401));
    vi.stubGlobal("fetch", fetch);
    view(<OwnerLoginPage />);
    ownerForm();
    await screen.findByLabelText("Mã xác thực");
    enterTotp();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByLabelText("Mã xác thực")).toHaveValue("");
    expect(getSessionSnapshot()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Quay về đăng nhập" }));
    expect(screen.getByLabelText("Mật khẩu")).toHaveValue("");
  });

  it("enrolls from an authenticated OWNER profile and clears the session after saving backup codes", async () => {
    startSession(token());
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("Authorization")).toMatch(/^Bearer /);
      if (url.endsWith("/enrollment")) return response({
        enrollmentToken: "fixture-enrollment-proof", secret: "fixture-enrollment-secret", expiresAt: expiresAt(),
      });
      return response({ backupCodes: ["fixture-new-backup"] });
    });
    vi.stubGlobal("fetch", fetch);
    view(<OwnerMfaProfile />, "/admin/profile");
    fireEvent.change(screen.getByLabelText("Mật khẩu hiện tại"), { target: { value: password } });
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    expect(await screen.findByText("fixture-enrollment-secret")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Mã xác thực"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Bật xác thực hai bước" }));
    expect(await screen.findByText("fixture-new-backup")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Đã lưu, về đăng nhập" }));
    expect(await screen.findByText("Cần đăng nhập OWNER")).toBeInTheDocument();
    expect(getSessionSnapshot()).toBeNull();
  });

  it("requires reenrollment after backup-code recovery and never starts a session", async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.endsWith("/login")) return response(challenge());
      if (url.endsWith("/recovery")) return response({
        status: "MFA_REENROLL_REQUIRED", challengeToken: "fixture-recovery-proof", expiresAt: expiresAt(),
      });
      if (url.endsWith("/re-enrollment")) return response({
        enrollmentToken: "fixture-enrollment-proof", secret: "fixture-enrollment-secret", expiresAt: expiresAt(),
      });
      return response({ backupCodes: ["fixture-new-backup"] });
    });
    vi.stubGlobal("fetch", fetch);
    view(<OwnerLoginPage />);
    ownerForm();
    fireEvent.click(await screen.findByRole("button", { name: "Dùng mã dự phòng" }));
    fireEvent.change(screen.getByLabelText("Mã dự phòng"), { target: { value: "fixture-old-backup" } });
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    await screen.findByText("Đăng ký lại ứng dụng xác thực để tiếp tục.");
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    expect(await screen.findByText("fixture-enrollment-secret")).toBeInTheDocument();
    enterTotp();
    expect(await screen.findByText("fixture-new-backup")).toBeInTheDocument();
    expect(screen.queryByText("fixture-enrollment-secret")).not.toBeInTheDocument();
    expect(getSessionSnapshot()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Đã lưu, về đăng nhập" }));
    expect(screen.queryByText("fixture-new-backup")).not.toBeInTheDocument();
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });
});

it("keeps tenant and staff on denial, then clears both only on confirmed switch", async () => {
  saveDeviceConfig({ tenantId, tenantCode: "demo", tenantName: "Quán thử" });
  startSession(token({ role: "CASHIER", branch_id: otherId }));
  let approved = false;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/approvers")
    ? response([{ approverId: otherId, displayName: "Quản lý ca" }])
    : approved ? response(true) : response(null, 403)));
  view(<DeviceSetupPage />, "/setup-test");
  fireEvent.click(screen.getByText("Yêu cầu phê duyệt"));
  fireEvent.change(await screen.findByLabelText("Người duyệt"), { target: { value: otherId } });
  function submit() {
    fireEvent.change(screen.getByLabelText("PIN phê duyệt"), { target: { value: "1234" } });
    fireEvent.click(screen.getByText("Duyệt và đăng xuất"));
  }
  submit();
  expect(await screen.findByText(/Chưa được duyệt/)).toBeInTheDocument();
  expect(screen.getByLabelText("PIN phê duyệt")).toHaveValue("");
  expect(getDeviceConfig()?.tenantId).toBe(tenantId);
  expect(getSessionSnapshot()?.claims.role).toBe("CASHIER");
  approved = true;
  submit();
  expect(await screen.findByLabelText("Mã gian hàng")).toHaveValue("");
  expect(getDeviceConfig()).toBeNull();
  expect(getSessionSnapshot()).toBeNull();
  cleanup(); vi.unstubAllGlobals();
});
