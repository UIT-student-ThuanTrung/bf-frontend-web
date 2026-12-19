import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { DashboardPage } from "@/features/admin/pages/DashboardPage";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, mockInventory, token } from "@/test/inventory-fixtures";

afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
});

it("previews the Owner dashboard without sending reporting or schedule requests", () => {
  startSession(token({ branch_id: branchA }));
  const fetcher = mockInventory();
  render(<AppProviders><MemoryRouter initialEntries={["/admin/dashboard?demo=1"]}>
    <DashboardPage />
  </MemoryRouter></AppProviders>);

  expect(screen.getByText("Dữ liệu mẫu để xem giao diện.")).toBeInTheDocument();
  expect(screen.getByText("12.300.000 đ")).toBeInTheDocument();
  expect(screen.getByText("84")).toBeInTheDocument();
  expect(screen.getByText("12")).toBeInTheDocument();
  expect(screen.getByText("Chưa chốt hết ca")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Chênh lệch két");
  const save = screen.getByRole("button", { name: "Lưu lịch" });
  expect(save).toBeDisabled();
  fireEvent.submit(save.closest("form")!);
  expect(fetcher).not.toHaveBeenCalled();
});
