import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { endSession, getSessionSnapshot, startSession } from "@/shared/auth/session";
import { branchA, inventoryView, mockInventory, tenantId, token } from "@/test/inventory-fixtures";
import { AccountProfilePage } from "./AccountProfilePage";

const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
  if (original) Object.defineProperty(navigator, "clipboard", original);
  else Reflect.deleteProperty(navigator, "clipboard");
});

it("copies only support identifiers on demand and explains denied clipboard access", async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  startSession(token({ role: "OWNER", branch_id: branchA }));
  mockInventory();
  inventoryView(<AccountProfilePage />);
  fireEvent.click(screen.getByText("Mã tra cứu khi cần hỗ trợ"));
  const button = screen.getByRole("button", { name: "Sao chép mã hỗ trợ" });
  expect(writeText).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(await screen.findByText("Đã sao chép mã hỗ trợ.")).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledWith([
    "Tài khoản: " + getSessionSnapshot()?.claims.subject, "Gian hàng: " + tenantId, "Chi nhánh: " + branchA,
  ].join("\n"));
  fireEvent.click(button);
  expect(await screen.findByText(/Không thể sao chép tự động/)).toBeInTheDocument();
});
