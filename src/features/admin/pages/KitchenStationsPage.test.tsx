import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { KitchenStationsPage } from "@/features/admin/pages/KitchenStationsPage";
import { StaffAssignmentModal } from "@/features/admin/components/kds/StaffAssignmentModal";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, defaultInventoryResponse, failure, inventoryView, json, mockInventory, tenantId, token } from "@/test/inventory-fixtures";

afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
});

it("shows a retry action for a failed station list and recovers to the empty state", async () => {
  startSession(token({ branch_id: branchA }));
  let ready = false;
  mockInventory((url, options) => new URL(url).pathname.endsWith("/prep-areas")
    ? Promise.resolve(ready ? json([]) : failure("KDS tạm thời gián đoạn", 503))
    : defaultInventoryResponse(url, options));
  inventoryView(<KitchenStationsPage />);

  expect(await screen.findByRole("heading", { name: "Không tải được danh sách trạm" })).toBeInTheDocument();
  expect(screen.queryByText("Chưa có khu vực chế biến nào.")).not.toBeInTheDocument();
  ready = true;
  fireEvent.click(screen.getByRole("button", { name: "Thử tải lại" }));
  expect(await screen.findByText("Chưa có khu vực chế biến nào.")).toBeInTheDocument();
});

it("shows the selected station's detail sections and marks only the required station input", async () => {
  startSession(token({ branch_id: branchA }));
  mockInventory((url, options) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/kitchen/prep-areas") {
      return Promise.resolve(json([
        { id: "kitchen", tenantId, branchId: branchA, areaName: "Bếp phở", areaCode: "BEP", mappingCount: 2 },
        { id: "bar", tenantId, branchId: branchA, areaName: "Quầy pha chế", areaCode: "BAR", mappingCount: 4 },
      ]));
    }
    if (path.startsWith("/api/v1/auth/")) return defaultInventoryResponse(url, options);
    return Promise.resolve(json([]));
  });
  inventoryView(<KitchenStationsPage />);

  const station = await screen.findByRole("button", { name: /Quầy pha chế/ });
  fireEvent.click(station);
  expect(station).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("heading", { name: "Cấu hình chi tiết — Quầy pha chế" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: /Đã gán vào trạm/ })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Gán thêm món hoặc nhóm món" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Thêm trạm chế biến" }));
  expect(screen.getByLabelText("Tên khu vực chế biến")).toBeRequired();
  expect(screen.getByLabelText("Máy in (tùy chọn)")).not.toBeRequired();
  expect(screen.getByLabelText("Mã trạm")).not.toBeRequired();
});

it("searches and selects an active cook from one keyboard-operable field", async () => {
  startSession(token({ branch_id: branchA }));
  const cook = { userId: "cook", fullName: "Đặng An", username: "bep_an", roleCode: "KITCHEN", status: "ACTIVE" };
  mockInventory(async (url) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/auth/staffs") return json([
      cook,
      { ...cook, userId: "other", fullName: "Nguyễn Bình", username: "bep_binh" },
      { ...cook, userId: "cashier", fullName: "Đặng Ánh", username: "quay", roleCode: "CASHIER" },
    ]);
    return json([{ prepAreaId: "kitchen" }]);
  });
  inventoryView(<StaffAssignmentModal branchId={branchA}
    stations={[{ id: "kitchen", tenantId, branchId: branchA, areaCode: "ALG-BEP", areaName: "Bếp phở" }]}
    onClose={vi.fn()} onNotice={vi.fn()} />);

  const input = await screen.findByRole("combobox", { name: /Nhân viên/ });
  fireEvent.change(input, { target: { value: "dang an" } });
  expect(await screen.findAllByRole("option")).toHaveLength(1);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  await screen.findByText("Đã tải phân công hiện tại.");
  expect(input).toHaveValue("Đặng An (bep_an)");
  expect(screen.getByRole("checkbox", { name: /Bếp phở/ })).toBeChecked();

  fireEvent.change(input, { target: { value: "text only" } });
  expect(screen.getByRole("button", { name: "Lưu phân công" })).toBeDisabled();
});
