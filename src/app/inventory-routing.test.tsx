import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AppProviders } from "@/app/providers";
import { RequireRole } from "@/shared/auth/RequireRole";
import { canAccessArea, canManageInventory, canSelectInventoryBranch, defaultRouteForRole, warehouseLoginPath, type UserRole } from "@/shared/auth/roles";
import { endSession, getSessionSnapshot, startSession } from "@/shared/auth/session";
import { saveDeviceConfig } from "@/shared/device/device-config";
import { DeviceLoginPage } from "@/features/auth/pages/DeviceLoginPage";
import { AdminStockPage, WarehouseEntryPage } from "@/features/inventory/pages/InventoryPages";
import { branchA, ingredientId, json, mockInventory, tenantId, token } from "@/test/inventory-fixtures";

function route(path = "/warehouse", actual = false) {
  return render(<AppProviders><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/warehouse" element={<RequireRole area="warehouse">{actual ? <WarehouseEntryPage /> : <p>Kho được phép</p>}</RequireRole>} />
    <Route path="/admin/ingredients" element={<RequireRole area="admin"><p>Admin được phép</p></RequireRole>} />
    <Route path="/admin/stock" element={<RequireRole area="admin"><AdminStockPage /></RequireRole>} />
    <Route path="/device/login" element={actual ? <DeviceLoginPage /> : <p>Cần nhập PIN</p>} />
    <Route path="/login" element={<p>Cần OWNER login</p>} /><Route path="/pos/shift" element={<p>Ca làm việc</p>} /><Route path="/pos/tables" element={<p>POS được phép</p>} />
    <Route path="/kds/kitchen" element={<p>KDS được phép</p>} /><Route path="/platform/tenants" element={<p>Portal được phép</p>} />
  </Routes></MemoryRouter></AppProviders>);
}
describe("Warehouse approved roles/navigation", () => {
  beforeEach(() => { endSession(); localStorage.clear(); });
  afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
  it.each<UserRole>(["OWNER", "MANAGER", "STOREKEEPER"])("%s được vào warehouse", role => { startSession(token({ role })); route(); expect(screen.getByText("Kho được phép")).toBeInTheDocument(); });
  it.each<UserRole>(["CASHIER", "WAITER", "KITCHEN", "SUPER_ADMIN"])("%s bị điều hướng về đúng area", role => {
    startSession(token(role === "SUPER_ADMIN" ? { role, tenant_id: undefined, is_platform_admin: true, access_profile: "ADMIN" } : { role })); route(); expect(screen.queryByText("Kho được phép")).not.toBeInTheDocument(); expect(canAccessArea(role, "warehouse")).toBe(false);
  });
  it("STOREKEEPER không được nâng quyền Admin để reuse view", () => { startSession(token({ role: "STOREKEEPER" })); route("/admin/ingredients"); expect(screen.queryByText("Admin được phép")).not.toBeInTheDocument(); expect(screen.getByText("Kho được phép")).toBeInTheDocument(); expect(defaultRouteForRole("STOREKEEPER")).toBe("/warehouse"); });
  it("unauthenticated warehouse về PIN; expired OWNER về owner login", () => { route(); expect(screen.getByText("Cần nhập PIN")).toBeInTheDocument(); cleanup(); startSession(token()); route(); act(() => endSession()); expect(screen.getByText("Cần OWNER login")).toBeInTheDocument(); });
  it("write và branch authorities không bị nâng cho staff", () => {
    expect(canManageInventory("MANAGER")).toBe(true); expect(canManageInventory("STOREKEEPER")).toBe(false); expect(canSelectInventoryBranch("MANAGER")).toBe(false); expect(canSelectInventoryBranch("OWNER")).toBe(true); expect(warehouseLoginPath("STOREKEEPER")).toBe("/device/login");
  });
  it.each<UserRole>(["OWNER", "MANAGER"])("%s mở link kho cũ sẽ đến tồn kho trong Admin", async role => {
    startSession(token({ role, branch_id: branchA }));
    mockInventory();
    route("/warehouse", true);
    expect(await screen.findByRole("table", { name: "Danh sách tồn kho" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Chức năng kho" })).not.toBeInTheDocument();
  });
  it("mở trực tiếp thẻ kho trong Admin khi phiếu nhập chuyển sang tồn kho", async () => {
    startSession(token({ branch_id: branchA }));
    mockInventory();
    route(`/admin/stock?ingredientId=${ingredientId}`, true);
    expect(await screen.findByRole("region", { name: "Thẻ kho" })).toBeInTheDocument();
  });
  it("Kho giữ nguyên phiên khi hủy đăng xuất và chuyển đúng khu vực khi đổi gian hàng", async () => {
    startSession(token({ role: "STOREKEEPER", branch_id: branchA }));
    mockInventory();
    route("/warehouse", true);
    await screen.findByRole("table", { name: "Danh sách tồn kho" });
    expect(screen.queryByText("Đăng xuất")).toBeNull();
    fireEvent.click(screen.getByLabelText("Thông tin của tôi"));
    expect(screen.getByRole("link", { name: /Đổi gian hàng trên thiết bị/ })).toHaveAttribute("href", "/device/setup?area=warehouse");
    fireEvent.click(screen.getByText("Đăng xuất"));
    fireEvent.click(screen.getByText("Ở lại"));
    expect(getSessionSnapshot()?.claims.role).toBe("STOREKEEPER");
    expect(screen.queryByText("Xác nhận đăng xuất")).toBeNull();
  });
  it("STOREKEEPER PIN → warehouse giữ refresh lifecycle và cấu hình thiết bị", async () => {
    saveDeviceConfig({ tenantId, tenantCode: "test", tenantName: "Kho thử" });
    const fetcher = mockInventory(); fetcher.mockImplementation(async (url, options) => {
      if (new URL(url).pathname.endsWith("/staffs/login")) return json({ accessToken: token({ role: "STOREKEEPER", branch_id: branchA }), refreshToken: "mock-refresh-" + "r".repeat(43), refreshExpiresAt: new Date(Date.now() + 8 * 3600000).toISOString(), tenantId, userId: "actor", roleCode: "STOREKEEPER", status: "ACTIVE" });
      const { defaultInventoryResponse } = await import("@/test/inventory-fixtures"); return defaultInventoryResponse(url, options);
    });
    route("/device/login", true); fireEvent.change(screen.getByLabelText("Tên đăng nhập"), { target: { value: "storekeeper" } }); fireEvent.change(screen.getByLabelText("Mã PIN"), { target: { value: "1234" } }); fireEvent.click(screen.getByRole("button", { name: "Đăng nhập ca" }));
    expect(await screen.findByRole("table", { name: "Danh sách tồn kho" })).toBeInTheDocument(); expect(getSessionSnapshot()?.claims.role).toBe("STOREKEEPER"); expect(getSessionSnapshot()?.refreshToken).toBeTruthy();
  });
});
