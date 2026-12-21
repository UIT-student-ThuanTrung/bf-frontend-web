import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, failure, ingredientId, inventoryView, tenantId, receiptId, json, mockInventory, otherId, token } from "@/test/inventory-fixtures";
import { TablesPage } from "../pages/TablesPage";
import { Reservations, ReservationSettings } from "./Reservations";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });
const table = { id: ingredientId, tableName: "Bàn 3", status: "AVAILABLE" };
const hold = { reservationId: otherId, tableId: ingredientId, guests: 3, appointment: "2030-06-01T12:00:00Z",
  startsAt: "2030-06-01T11:50:00Z", endsAt: "2030-06-01T12:10:00Z", holding: true, occupied: false };
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

// MOCK: Order reservation responses for authenticated users.
it.each([true, false])("keeps contacts off the floor and refuses occupied arrivals (%s)", async occupied => {
  startSession(token({ role: "WAITER", branch_id: branchA }));
  const row = { ...hold, occupied };
  const fetcher = mockInventory(async () => json({ hold: row, guestName: "Khách thử", phone: "0900000000" }));
  const arrive = vi.fn();
  inventoryView(<Reservations rows={[row]} tables={[table]} update={async () => {}} arrive={arrive} />);
  expect(screen.queryByText(/Khách thử/)).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/Bàn 3 ·/));
  await screen.findByText(/Khách thử/);
  if (occupied) {
    expect(screen.getByText("Nhận khách và chọn ca")).toBeDisabled();
    expect(arrive).not.toHaveBeenCalled();
  } else {
    await click("Nhận khách và chọn ca");
    expect(arrive).toHaveBeenCalledWith(row);
    expect(screen.queryByText(/Khách thử/)).toBeNull();
  }
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("warns on overlap without duplicating a booking on retry", async () => {
  startSession(token({ role: "CASHIER", branch_id: branchA }));
  const fetcher = mockInventory(async () => failure("RESERVATION_OVERLAP", 409));
  inventoryView(<Reservations tables={[table]} rows={[]} arrive={vi.fn()} update={async () => {}} />);
  await click("Đặt bàn");
  fill("Bàn đặt", ingredientId);
  fill("Tên khách", "Khách thử");
  fill("Điện thoại", "0900000000");
  fill("Số khách", "3");
  fill("Giờ hẹn", "2030-06-01T19:00");
  await click("Xác nhận đặt bàn");
  await screen.findByText(/Kiểm tra lịch trùng/);
  await click("Xác nhận đặt bàn");
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  const [first, second] = fetcher.mock.calls.map(([, opts]) => bodyOf(opts));
  expect(first).toEqual(second);
  expect(first.tableId).toBe(ingredientId);
  expect(first.reservationId).toBeTruthy();
});

it("requires explicit before and after minutes and sends no branch override", async () => {
  startSession(token({ role: "MANAGER", branch_id: branchA }));
  const fetcher = mockInventory(async (_url, opts) => opts?.method === "PUT" ? json(bodyOf(opts)) : failure("RESERVATION_WINDOW_REQUIRED", 409));
  inventoryView(<ReservationSettings />);
  await click("Cấu hình giữ bàn");
  await screen.findByText("Chưa cấu hình thời gian giữ bàn.");
  expect(screen.getByLabelText("Số phút trước giờ hẹn")).toHaveValue(null);
  fill("Số phút trước giờ hẹn", "10");
  fill("Số phút sau giờ hẹn", "15");
  await click("Lưu thời gian giữ");
  await screen.findByText(/Đã lưu thời gian/);
  expect(bodyOf(fetcher.mock.calls[1][1])).toEqual({ beforeMinutes: 10, afterMinutes: 15 });
});

it("links WAITER arrival to an explicitly selected open shift without sending guest data", async () => {
  startSession(token({ role: "WAITER", branch_id: branchA, sub: otherId }));
  const sent: unknown[] = [];
  mockInventory(async (url, opts) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/overview")) return json({ tenantId, branchId: branchA, areas: [{
      id: receiptId, areaName: "Sảnh", branchId: branchA, tenantId, tables: [
        { ...table, areaName: "Sảnh", branchId: branchA, tenantId, capacity: 4 },
      ],
    }] });
    if (path.endsWith("/reservations")) return json([hold]);
    if (path.endsWith("/reservations/" + otherId)) return json({ hold, guestName: "Khách thử", phone: "0900000000" });
    if (path.endsWith("/order-counters")) return json([{ shiftId: receiptId, label: "Quầy 1" }]);
    if (path.endsWith("/orders") && opts?.method === "POST") {
      sent.push(bodyOf(opts));
      return failure("RESERVATION_NOT_ACTIVE", 409);
    }
    return failure("Unknown", 404);
  });
  inventoryView(<TablesPage />);
  fireEvent.click(await screen.findByText(/Bàn 3 · .*Đang giữ/));
  await click("Nhận khách và chọn ca");
  await screen.findByLabelText(/Quầy và ca đang mở/);
  expect(screen.queryByText("Mở đơn từ đặt bàn")).toBeNull();
  fireEvent.change(screen.getByLabelText(/Quầy và ca đang mở/), { target: { value: receiptId } });
  await click("Mở đơn từ đặt bàn");
  await screen.findByText("Lượt đặt bàn không còn hiệu lực. Hãy tải lại danh sách.");
  expect(sent).toEqual([{ orderId: expect.any(String), shiftId: receiptId, tableId: ingredientId, reservationId: otherId,
    source: "WAITER_TABLET", orderType: "DINE_IN" }]);
});
