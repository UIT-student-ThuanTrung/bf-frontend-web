import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, ingredientId, inventoryView, json, mockInventory, token } from "@/test/inventory-fixtures";
import { UsagePicker, usagePayload, type ActualUsage } from "./UsagePicker";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
const item = { ingredientId, ingredientCode: "NL-02", name: "Chanh", baseUnit: "g" };
function Picker() {
  const [value, set] = useState<ActualUsage>();
  return <><UsagePicker value={value} change={set} /><output>{JSON.stringify(usagePayload(value))}</output></>;
}
it("chỉ trả lượng hợp lệ hoặc xác nhận chưa dùng", () => {
  expect(usagePayload()).toBeNull();
  expect(usagePayload({ none: true, entries: [] })).toEqual([]);
  for (const amount of ["", "-1", "0", "2.3412", "2e3"]) {
    expect(usagePayload({ none: false, entries: [{ ...item, amount }] })).toBeNull();
  }
});
it("tra theo tên và ghi lượng theo đơn vị kho mà không nhập ID", async () => {
  startSession(token({ role: "CASHIER", branch_id: branchA }));
  const calls = mockInventory(async () => json([item]));
  inventoryView(<Picker />);
  fireEvent.change(screen.getByLabelText("Tên hoặc mã nguyên liệu"), { target: { value: "Chanh" } });
  fireEvent.click(screen.getByRole("button", { name: "Tìm nguyên liệu" }));
  fireEvent.click(await screen.findByText("Chanh · NL-02 (g)"));
  expect(calls.mock.calls[0][0]).toContain("/ingredients/pos-usage?q=Chanh");
  fireEvent.change(screen.getByPlaceholderText("Lượng thực dùng"), { target: { value: "2,5" } });
  expect(screen.getByLabelText("Chưa dùng nguyên liệu")).toBeDisabled();
  expect(screen.getByRole("status").textContent).toBe(JSON.stringify([{ ingredientId, quantity: 2.5 }]));
  fireEvent.click(screen.getByText("Bỏ Chanh"));
  fireEvent.click(screen.getByLabelText("Chưa dùng nguyên liệu"));
  expect(screen.getByRole("status").textContent).toBe("[]");
});
