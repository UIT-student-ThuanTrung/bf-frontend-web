import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  listKitchenTickets,
  listMyStations,
  type KitchenTicketItemResponse,
  type KitchenTicketResponse,
} from "@/features/kds/api/kds-api";
import { KitchenPage } from "./KitchenPage";

vi.mock("@/features/kds/api/kds-api", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/features/kds/api/kds-api")>(),
  listKitchenTickets: vi.fn(),
  listMyStations: vi.fn().mockResolvedValue([{
    id: "kitchen", tenantId: "tenant", branchId: "branch", areaCode: "BEP", areaName: "Bếp",
  }]),
  listPrepAreaDishesStatus: vi.fn().mockResolvedValue([]),
  sendStationHeartbeat: vi.fn().mockResolvedValue(undefined),
}));

const ticket: KitchenTicketResponse = {
  id: "ticket", prepAreaId: "kitchen", prepAreaName: "Bếp", ticketNumber: "001",
  orderCode: "ORD1", orderType: "DINE_IN", tableName: "Bàn ghi đơn", status: "QUEUED", items: [],
};

function line(name: string, table: string | null, status: KitchenTicketItemResponse["status"] = "QUEUED") {
  return { id: name, ticketId: ticket.id, orderId: "order", productName: name, servingTableName: table, quantity: 1, status };
}

function renderKitchen(response: KitchenTicketResponse) {
  vi.mocked(listKitchenTickets).mockResolvedValue([response]);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={queryClient}><MemoryRouter><KitchenPage /></MemoryRouter></QueryClientProvider>);
  return userEvent.setup();
}

describe("KDS serving destinations", () => {
  afterEach(cleanup);

  it("shows station-load failures and reads tickets only after a station is available", async () => {
    vi.mocked(listKitchenTickets).mockClear();
    vi.mocked(listMyStations).mockRejectedValueOnce(new Error("Unavailable"));
    const user = renderKitchen(ticket);

    expect(await screen.findByText("Không tải được danh sách trạm chế biến.")).toBeVisible();
    expect(listKitchenTickets).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Tải lại danh sách trạm" }));
    expect(await screen.findByRole("button", { name: "Bếp" })).toBeVisible();
    expect(listKitchenTickets).toHaveBeenCalledWith("kitchen");
  });

  it("shows line destinations across views and keeps the cancellation notice", async () => {
    const user = renderKitchen({ ...ticket, items: [
      line("Cơm", "Bàn 12"),
      line("Phở", "Bàn 16"),
      line("Trà", "Bàn 21", "DONE"),
      { ...line("Súp", "Bàn 03", "CANCELLED"), cancelReason: "OUT_OF_STOCK" },
    ] });

    expect(await screen.findByText("Bàn 12")).toBeVisible();
    expect(screen.getByText("Bàn 21")).toBeVisible();
    expect(screen.getByText(/Dừng chế biến · Hết món/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Theo món" }));
    expect(screen.getByText("Bàn 16")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Theo phòng/bàn" }));
    expect(screen.getByText("Nhiều bàn")).toBeVisible();
    expect(screen.getByText("Bàn 12")).toBeVisible();
    expect(screen.getByText("Bàn 16")).toBeVisible();
  });

  it("uses the common live destination and retains the historical destination", async () => {
    const user = renderKitchen({ ...ticket, items: [
      line("Cơm", "Bàn 12"),
      line("Trà", "Bàn 12", "DONE"),
      line("Bánh", "Bàn 03", "SERVED"),
    ] });

    await screen.findByText("Cơm");
    await user.click(screen.getByRole("button", { name: "Theo phòng/bàn" }));
    expect(screen.queryByText("Nhiều bàn")).not.toBeInTheDocument();
    expect(screen.getAllByText("Bàn 12")).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: /Đã ra món/ }));
    expect(screen.getByText("Bàn 03 • ORD1")).toBeVisible();
  });

  it.each([null, "006", "invalid"])("preserves the takeaway label for queue number %s", async (queueNo) => {
    const user = renderKitchen({ ...ticket, orderType: "TAKEAWAY", queueNo: queueNo ?? undefined, items: [line("Cơm", "Bàn 12")] });
    await screen.findByText("Cơm");
    await user.click(screen.getByRole("button", { name: "Theo phòng/bàn" }));
    expect(screen.getByText(queueNo === "006" ? "Mang đi #006" : "Mang đi")).toBeVisible();
    expect(screen.queryByText("Bàn 12")).not.toBeInTheDocument();
  });
});
