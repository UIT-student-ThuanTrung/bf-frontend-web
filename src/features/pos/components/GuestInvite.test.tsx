import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GuestInvite } from "./GuestInvite";
import { apiClient } from "@/shared/api/client";
import QRCode from "qrcode";

vi.mock("@/shared/api/client", async original => ({
  ...await original<typeof import("@/shared/api/client")>(),
  apiClient: vi.fn().mockRejectedValue(new Error("stop after capture")),
}));
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,cXJjb2Rl") } }));
vi.mock("@/shared/auth/session", () => ({ getSessionSignal: () => new AbortController().signal }));
vi.mock("../api/tickets", () => ({
  orderDrawers: async () => [{ shiftId: "shift" }],
  menu: async () => ["sold", "disabled", "available"].map(id => ({
    id, productName: id, status: "ACTIVE", isAvailable: id !== "sold",
    variants: [
      { id, isActive: true, basePrice: 35000, sizeName: "M" },
      { id: "hidden", isActive: false, basePrice: 25000, sizeName: "S" },
    ],
  })),
  menuOptions: async (id: string) => ({ available: id !== "disabled", groups: [] }),
}));

afterEach(cleanup);
it("excludes locked tables, sold-out items and inactive variants from the guest snapshot", async () => {
  const table = { id: "table", area: "A", name: "1", status: "AVAILABLE" as const };
  render(<QueryClientProvider client={new QueryClient()}>
    <GuestInvite tables={[table, { ...table, id: "other", name: "2", locked: true }]} />
  </QueryClientProvider>);
  fireEvent.click(screen.getByText("QR gọi món tại bàn"));
  expect(screen.queryByText("A · 2")).toBeNull();
  fireEvent.click(screen.getByText("A · 1"));
  await waitFor(() => expect(apiClient).toHaveBeenCalledWith("/api/v1/orders/guest-tables", expect.objectContaining({
    body: { tableId: "table", shiftId: "shift", dishes: [{ variant: "available", name: "available · M", price: 35000, groups: [] }] },
  })));
});

it("encodes the guest route and opens the same link for testing", async () => {
  const id = "6b148ee0-ead2-44d5-8e95-97731fd85074";
  vi.mocked(apiClient).mockResolvedValueOnce({ invite: id, orderId: id, deadline: new Date(Date.now() + 60_000).toISOString() });
  render(<QueryClientProvider client={new QueryClient()}>
    <GuestInvite tables={[{ id, area: "A", name: "1", status: "AVAILABLE" }]} />
  </QueryClientProvider>);
  fireEvent.click(screen.getByText("QR gọi món tại bàn"));
  fireEvent.click(screen.getByText("A · 1"));
  const url = location.origin + "/guest#" + id;
  expect(await screen.findByRole("link", { name: "Mở trang gọi món để thử" })).toHaveAttribute("href", url);
  expect(QRCode.toDataURL).toHaveBeenCalledWith(url, expect.objectContaining({ margin: 4 }));
});
