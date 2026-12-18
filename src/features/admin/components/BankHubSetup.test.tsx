import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, inventoryView, json, mockInventory, token } from "@/test/inventory-fixtures";
import { BankHubSetup } from "./BankHubSetup";

afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
});

it("loads a hosted link, refreshes linked accounts and chooses the branch receiving account", async () => {
  startSession(token({ branch_id: branchA }));
  let linked = false;
  const select = vi.fn();
  const account = { id: branchA, bankBin: "970415", bankName: "VietinBank", accountNumber: "00123456",
    accountName: "CHU CUA HANG", selected: false };
  mockInventory(async (url, options) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/link")) return json({ url: `https://bankhub.sepay.vn/link/${branchA}` });
    if (path.endsWith("/accounts")) return json(linked ? [account] : []);
    select(bodyOf(options));
    return json({ branchId: branchA, accountNumber: account.accountNumber });
  });
  const onSelected = vi.fn();
  inventoryView(<BankHubSetup branchId={branchA} onSelected={onSelected} />);
  fireEvent.click(screen.getByRole("button", { name: "Kết nối ngân hàng" }));
  expect(await screen.findByRole("link", { name: "Mở trang xác thực SePay" }))
    .toHaveAttribute("href", `https://bankhub.sepay.vn/link/${branchA}`);
  linked = true;
  const refresh = screen.getByRole("button", { name: "Tải lại tài khoản" });
  await waitFor(() => expect(refresh).toBeEnabled());
  fireEvent.click(refresh);
  fireEvent.click(await screen.findByRole("button", { name: "Dùng tài khoản này" }));
  await waitFor(() => expect(onSelected).toHaveBeenCalledWith({ branchId: branchA, accountNumber: "00123456" }));
  expect(select).toHaveBeenCalledWith({ accountId: branchA });
});
