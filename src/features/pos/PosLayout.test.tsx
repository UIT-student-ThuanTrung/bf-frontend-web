import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, getSessionSnapshot, startSession } from "@/shared/auth/session";
import { branchA, inventoryView, json, mockInventory, token } from "@/test/inventory-fixtures";
import { PosLayout } from "./PosLayout";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

// MOCK: current authenticated branch and logout.
it("shows staff identity and requires an explicit logout confirmation", async () => {
  startSession(token({role:"CASHIER",branch_id:branchA}));
  let exits = 0;
  mockInventory(async url => {
    if (url.endsWith("/logout")) exits++;
    return json({branchId:branchA,name:"Bình Thạnh"});
  });
  inventoryView(<PosLayout/>);
  expect(await screen.findByText("Bình Thạnh")).toBeVisible();
  expect(screen.queryByText("Đổi gian hàng trên thiết bị")).toBeNull();
  fireEvent.click(screen.getByLabelText("Thông tin của tôi"));
  expect(screen.getByRole("link", { name: /Đổi gian hàng trên thiết bị/ })).toHaveAttribute("href","/device/setup?area=pos");
  fireEvent.click(screen.getByText("Đóng"));
  fireEvent.click(screen.getByLabelText("Thông tin của tôi"));
  fireEvent.click(screen.getByText("Đăng xuất"));
  fireEvent.click(screen.getByText("Ở lại"));
  expect(getSessionSnapshot()).toBeTruthy();
  expect(exits).toBe(0);
  fireEvent.click(screen.getByLabelText("Thông tin của tôi"));
  fireEvent.click(screen.getByText("Đăng xuất"));
  fireEvent.click(screen.getByText("Xác nhận đăng xuất"));
  await waitFor(()=>expect(exits).toBe(1));
  await waitFor(()=>expect(getSessionSnapshot()).toBeNull());
});
