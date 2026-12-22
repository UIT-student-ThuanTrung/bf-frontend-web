import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, inventoryView, json, mockInventory, token } from "@/test/inventory-fixtures";
import { KitchenAccount } from "./KitchenAccount";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

it("shows the active kitchen identity and only logs out on confirmation", async () => {
  startSession(token({ role: "KITCHEN", branch_id: branchA }), Date.now(), { fullName: "An", tenantName: "Quán A" });
  const logout = vi.fn(async () => {});
  const calls: string[] = [];
  mockInventory(async url => {
    calls.push(url);
    return json({ branchId: branchA, name: "Thủ Đức" });
  });
  inventoryView(<KitchenAccount logout={logout} loggingOut={false} />);
  expect(await screen.findByText("Thủ Đức")).toBeVisible();
  expect(calls).toEqual([expect.stringMatching(/current-branch$/)]);
  expect(screen.getByText("An")).toBeVisible();
  expect(screen.getByText("Bếp / Bar")).toBeVisible();
  fireEvent.click(screen.getByLabelText("Thông tin của tôi"));
  expect(screen.getByText("Gian hàng · Quán A")).toBeVisible();
  expect(screen.getByRole("link", { name: /Đổi gian hàng trên thiết bị/ })).toHaveAttribute("href", "/device/setup?area=kds");
  fireEvent.click(screen.getByText("Đóng"));
  fireEvent.click(screen.getByLabelText("Thông tin của tôi"));
  fireEvent.click(screen.getByText("Đăng xuất"));
  fireEvent.click(screen.getByText("Ở lại"));
  expect(logout).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("Thông tin của tôi"));
  fireEvent.click(screen.getByText("Đăng xuất"));
  fireEvent.click(screen.getByText("Xác nhận đăng xuất"));
  expect(logout).toHaveBeenCalledTimes(1);
});

it("rejects a mismatched branch and keeps the operator visible", async () => {
  startSession(token({ role: "KITCHEN", branch_id: branchA }), Date.now(), { username: "bep01" });
  mockInventory(async () => json({ branchId: branchB, name: "Sai quán" }));
  inventoryView(<KitchenAccount logout={vi.fn()} loggingOut={false} />);
  expect(await screen.findByText("Chưa đọc được chi nhánh")).toBeVisible();
  expect(screen.queryByText("Sai quán")).toBeNull();
  expect(screen.getByText("bep01")).toBeVisible();
});

it.each(["OWNER", "MANAGER"])("uses the selected branch for %s", async role => {
  startSession(token({ role, branch_id: branchA }));
  mockInventory();
  inventoryView(<KitchenAccount logout={vi.fn()} loggingOut={false} />);
  expect(await screen.findByText("Kho A")).toBeVisible();
  expect(screen.queryByText("Kho B")).toBeNull();
  fireEvent.click(screen.getByLabelText("Thông tin của tôi"));
  expect(!!screen.queryByText("Đổi gian hàng trên thiết bị")).toBe(role !== "OWNER");
});
