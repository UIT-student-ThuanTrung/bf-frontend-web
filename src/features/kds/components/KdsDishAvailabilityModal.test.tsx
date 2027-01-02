import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { KdsDishAvailabilityModal } from "./KdsDishAvailabilityModal";

afterEach(() => {
  cleanup();
});

it("shows error state with retry and distinct empty-station guidance", () => {
  const onRetry = vi.fn();
  const { rerender } = render(
    <MemoryRouter>
      <KdsDishAvailabilityModal
        stationName="Quầy pha chế"
        dishes={[]}
        isLoading={false}
        isError
        errorMessage="Mất kết nối catalog-service"
        isUpdating={false}
        onRetry={onRetry}
        onToggle={vi.fn()}
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  );

  expect(screen.getByText(/Không thể tải danh sách món của trạm Quầy pha chế/)).toBeInTheDocument();
  expect(screen.getByText("Mất kết nối catalog-service")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
  expect(onRetry).toHaveBeenCalledOnce();

  rerender(
    <MemoryRouter>
      <KdsDishAvailabilityModal
        stationName="Quầy pha chế"
        dishes={[]}
        isLoading={false}
        isError={false}
        isUpdating={false}
        canConfigureStations
        onRetry={onRetry}
        onToggle={vi.fn()}
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  );

  expect(screen.getByText(/Trạm Quầy pha chế chưa được gán danh mục hoặc món nào/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Cấu hình trạm bếp/ })).toHaveAttribute("href", "/admin/kitchen-stations");
});

it("submits custom reason detail and timed auto-resume, and displays availableAgainAt", () => {
  const onToggle = vi.fn();
  render(
    <MemoryRouter>
      <KdsDishAvailabilityModal
        stationName="Quầy pha chế"
        dishes={[
          {
            productId: "p-1",
            productCode: "QA-P010",
            productName: "Cà phê muối",
            isAvailable: true,
          },
          {
            productId: "p-2",
            productCode: "QA-P022",
            productName: "Trà đào cam sả",
            isAvailable: false,
            reasonDetail: "Hết đào ngâm",
            availableAgainAt: "2027-01-02T11:30:00Z",
          },
        ]}
        isLoading={false}
        isUpdating={false}
        feedback={{ tone: "success", text: "Đã đồng bộ sang POS." }}
        onToggle={onToggle}
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  );

  expect(screen.getByText("Đã đồng bộ sang POS.")).toBeInTheDocument();
  expect(screen.getByText(/Lý do: Hết đào ngâm/)).toBeInTheDocument();
  expect(screen.getByText(/Dự kiến mở lại:/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Lý do khác" }));
  fireEvent.change(screen.getByLabelText("Chi tiết lý do báo hết"), {
    target: { value: "Hết kem muối, 19h có lại" },
  });
  fireEvent.change(screen.getByLabelText("Thời điểm tự mở bán lại"), {
    target: { value: "2h" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Báo hết món/ }));

  expect(onToggle).toHaveBeenCalledOnce();
  const payload = onToggle.mock.calls[0][0];
  expect(payload.productId).toBe("p-1");
  expect(payload.available).toBe(true);
  expect(payload.reasonCode).toBe("OTHER");
  expect(payload.reasonDetail).toBe("Hết kem muối, 19h có lại");
  expect(payload.autoResumeOnNewDay).toBe(false);
  expect(typeof payload.customResumeTime).toBe("string");
});
