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
