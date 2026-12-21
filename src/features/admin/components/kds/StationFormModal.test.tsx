import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, branchB, ingredientId, otherId, receiptId, tenantId, token, inventoryView, mockInventory, json } from "@/test/inventory-fixtures";
import { StationFormModal } from "./StationFormModal";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
it("chỉ chọn màn hình của trạm hoạt động trong gian hàng và chi nhánh hiện tại", () => {
  startSession(token({ role: "OWNER", branch_id: branchA }));
  mockInventory(async () => json([]));
  const send = vi.fn();
  const station = { id: receiptId, tenantId, branchId: branchA, areaName: "Bếp nóng", areaCode: "B01", kdsDeviceId: ingredientId };
  inventoryView(<StationFormModal mode="create" branchId={branchA} defaultSortOrder={2}
    isSubmitting={false} onClose={vi.fn()} onSubmitCreate={send} onSubmitEdit={vi.fn()}
    stations={[station, { ...station, areaName: "Chi nhánh khác", branchId: branchB, kdsDeviceId: otherId },
      { ...station, areaName: "Quán khác", tenantId: otherId, kdsDeviceId: otherId },
      { ...station, areaName: "Đã ngừng", isActive: false, kdsDeviceId: otherId }]} />);
  expect(screen.queryByText(/Chi nhánh khác|Quán khác|Đã ngừng/)).toBeNull();
  expect(screen.getByText("Dùng chung với Bếp nóng (B01)")).toBeInTheDocument();
  const select = screen.getByLabelText(/Màn hình bếp/);
  fireEvent.change(select, { target: { value: ingredientId } });
  fireEvent.change(screen.getByLabelText(/Tên khu vực/), { target: { value: "Bar" } });
  fireEvent.submit(select.closest("form")!);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ kdsDeviceId: ingredientId }));
});

it("registers a named screen without creating a station and only selects a scoped result", async () => {
  startSession(token({ role: "OWNER", branch_id: branchA }));
  const rows = [{ id: otherId, branchId: branchB, tenantId, displayName: "Ngoài chi nhánh" }];
  mockInventory(async (url, init) => {
    if (!url.includes("kds-screens")) return json([]);
    if (init?.method !== "POST") return json(rows);
    rows.push({ id: ingredientId, branchId: branchA, tenantId, displayName: "Màn hình pha chế" });
    return json(rows[1], 201);
  });
  const send = vi.fn();
  inventoryView(<StationFormModal mode="create" branchId={branchA} defaultSortOrder={1}
    isSubmitting={false} onClose={vi.fn()} onSubmitCreate={send} onSubmitEdit={vi.fn()} />);
  fireEvent.click(screen.getByText("Đăng ký màn hình bếp"));
  fireEvent.change(screen.getByLabelText("Tên màn hình"), { target: { value: "Màn hình pha chế" } });
  fireEvent.click(screen.getByText("Đăng ký và chọn"));
  await screen.findByText("Màn hình pha chế");
  expect(screen.queryByText("Ngoài chi nhánh")).toBeNull();
  expect(send).not.toHaveBeenCalled();
  const select = screen.getByLabelText(/Màn hình bếp/);
  expect(select).toHaveValue(ingredientId);
  fireEvent.change(screen.getByLabelText(/Tên khu vực/), { target: { value: "Bar" } });
  fireEvent.submit(select.closest("form")!);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ kdsDeviceId: ingredientId }));
});
