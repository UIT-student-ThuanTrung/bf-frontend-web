import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { ShiftPage } from "@/features/pos/pages/ShiftPage";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, branchB, defaultInventoryResponse, failure, inventoryView, json, mockInventory, otherId, receiptId, tenantId, token } from "@/test/inventory-fixtures";

// MOCK: Auth POS devices and Cashflow shift policy on a verified branch.
function setup(role: string, conflict = false, foreign = false, inAdmin = false, revokedCount = 0) {
  startSession(token({ sub: otherId, branch_id: branchA, role }));
  const pos = { deviceId: receiptId, deviceType: "POS", label: "Quầy A", tenantId, branchId: foreign ? branchB : branchA, status: "ACTIVE" };
  const revoked = Array.from({ length: revokedCount }, (_, index) => ({
    ...pos, deviceId: crypto.randomUUID(), label: "Quầy cũ " + (index + 1), status: "REVOKED",
  }));
  let bound = false;
  let revision = "";
  const writes: Record<string, unknown>[] = [];
  const fetcher = mockInventory(async (url, options) => {
    const path = new URL(url, "https://test.invalid").pathname;
    if (path === "/api/v1/auth/branches") return defaultInventoryResponse(url, options);
    if (path.endsWith("/current")) return json({ tenantId, actorId: otherId, branchId: branchA, device: bound ? pos : null });
    if (options?.method === "POST") {
      const body = bodyOf(options); writes.push(body);
      if (path.endsWith("/bind")) bound = true;
      if (path.endsWith("/revoke")) pos.status = "REVOKED";
      if (path.endsWith("/shift-policy")) {
        if (conflict) { revision = branchB; return failure("Cấu hình đã thay đổi", 409); }
        revision = String(body.operationId); return json({ revision, blind: body.blind, threshold: body.threshold });
      }
      return json(pos);
    }
    if (path.endsWith("/shift-policy")) return json(revision ? [{ revision, threshold: "2000", blind: true }] : []);
    return json([pos, ...revoked]);
  });
  inventoryView(inAdmin
    ? <Routes><Route element={<AdminLayout />}><Route index element={<ShiftPage inAdmin />} /></Route></Routes>
    : <ShiftPage />);
  return { fetcher, writes };
}
afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
it("keeps the Admin frame and its table link for the management route", async () => {
  setup("OWNER", false, false, true);
  expect(screen.getByRole("navigation", { name: "Điều hướng quản trị" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sơ đồ bàn" })).toHaveAttribute("href", "/admin/tables");
  expect(await screen.findByText("Chi nhánh Kho A")).toBeInTheDocument();
});
it("cashier binds only once without reading the management policy", async () => {
  const { fetcher } = setup("CASHIER");
  fireEvent.click(await screen.findByText("Gắn quầy Quầy A"));
  await screen.findByText("Quầy của phiên · Quầy A");
  expect(screen.queryByText("Gắn quầy Quầy A")).toBeNull();
  expect(screen.queryByText("Đăng ký quầy")).toBeNull();
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("/shift-policy"))).toBe(false);
});
it("requires explicit management choices and re-reads changed policy after conflict", async () => {
  const { writes } = setup("MANAGER", true);
  await screen.findByText("Quầy A");
  const threshold = await screen.findByLabelText("Ngưỡng chênh lệch (₫)");
  expect(threshold).toHaveValue("");
  fireEvent.click(screen.getByText("Lưu cấu hình")); expect(writes).toHaveLength(0);
  fireEvent.change(screen.getByLabelText("Chốt mù"), { target: { value: "no" } });
  fireEvent.change(threshold, { target: { value: "1000" } });
  fireEvent.click(screen.getByText("Lưu cấu hình"));
  await screen.findByText("Cấu hình đã thay đổi");
  expect(writes[0]).toMatchObject({ threshold: "1000", blind: false });
  expect(writes[0]).not.toHaveProperty("previousRevision");
  await waitFor(() => expect(screen.getByLabelText("Ngưỡng chênh lệch (₫)")).toHaveValue("2.000"));
});
it("registers by label and confirms before revoking", async () => {
  const { writes, fetcher } = setup("OWNER");
  await screen.findByRole("heading", { name: "Quầy hoạt động tại chi nhánh" });
  expect(screen.queryByRole("button", { name: "Gắn quầy Quầy A" })).toBeNull();
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("/pos-devices/current"))).toBe(false);
  fireEvent.change(await screen.findByLabelText("Tên quầy"), { target: { value: " Quầy A " } });
  fireEvent.click(screen.getByText("Đăng ký quầy"));
  await screen.findByText("Đã đăng ký quầy.");
  expect(writes[0]).toMatchObject({ label: "Quầy A", operationId: expect.any(String) });
  await waitFor(() => expect(screen.getByText("Thu hồi Quầy A")).toBeEnabled());
  fireEvent.click(screen.getByText("Thu hồi Quầy A"));
  expect(writes).toHaveLength(1);
  fireEvent.click(screen.getByText("Xác nhận thu hồi"));
  const history = await screen.findByRole("button", { name: "Xem quầy đã thu hồi (1)" });
  expect(screen.queryByText("Quầy A")).toBeNull();
  fireEvent.click(history);
  expect(screen.getByText("Quầy A")).toBeVisible();
  expect(writes).toHaveLength(2);
});
it("keeps a large revoked register history collapsed and paginated for management", async () => {
  setup("MANAGER", false, false, false, 100);
  const history = await screen.findByRole("button", { name: "Xem quầy đã thu hồi (100)" });
  expect(screen.queryByText("Quầy cũ 1")).toBeNull();
  fireEvent.click(history);
  expect(screen.getByText("Quầy cũ 10")).toBeVisible();
  expect(screen.queryByText("Quầy cũ 11")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  expect(screen.getByText("Quầy cũ 11")).toBeVisible();
  expect(screen.getByText("Trang 2 / 10")).toBeVisible();
});
it("denies WAITER before fetching registers", () => {
  const { fetcher } = setup("WAITER");
  expect(screen.getByRole("alert")).toHaveTextContent("Không có quyền");
  expect(fetcher).not.toHaveBeenCalled();
});
it("rejects foreign branch rows", async () => {
  setup("CASHIER", false, true);
  await screen.findByText(/Quầy không thuộc chi nhánh/);
  expect(screen.queryByText("Quầy A")).toBeNull();
});
