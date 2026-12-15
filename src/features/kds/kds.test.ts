import { describe, expect, it } from "vitest";
import { isDishAvailable } from "./api/kds-api";
import type { KitchenTicketItem } from "./types";

function nextStatus(status: KitchenTicketItem["status"]): KitchenTicketItem["status"] {
  if (status === "PENDING") return "COOKING";
  return "DONE";
}

describe("KDS Ticket 1-Touch Status Transitions (US-11)", () => {
  it("chuyển PENDING sang COOKING rồi sang DONE", () => {
    let status: KitchenTicketItem["status"] = "PENDING";
    status = nextStatus(status);
    expect(status).toBe("COOKING");

    status = nextStatus(status);
    expect(status).toBe("DONE");
  });

  it("xác định phiếu hoàn tất khi toàn bộ món đều DONE", () => {
    const items: KitchenTicketItem[] = [
      { id: "1", name: "Phở", quantity: 1, status: "DONE" },
      { id: "2", name: "Trà", quantity: 1, status: "DONE" },
    ];
    const allDone = items.every((i) => i.status === "DONE");
    expect(allDone).toBe(true);
  });

  it("đọc đúng trạng thái available từ Jackson Lombok boolean isAvailable", () => {
    expect(isDishAvailable({ available: true })).toBe(true);
    expect(isDishAvailable({ available: false })).toBe(false);
    expect(isDishAvailable({ isAvailable: false })).toBe(false);
    expect(isDishAvailable({ isAvailable: true })).toBe(true);
  });
});
