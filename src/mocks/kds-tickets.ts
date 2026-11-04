import type { KitchenTicket } from "@/features/kds/types";

// MOCK: thay bằng danh sách phiếu chế biến của kitchen-service (REST khi tải lại, STOMP khi có phiếu mới).
export const mockKitchenTickets: KitchenTicket[] = [
  {
    id: "t1",
    orderNumber: "#012",
    tableName: "Bàn 01",
    elapsedMinutes: 3,
    items: [
      { id: "i1", name: "Trà sữa Ô Long nướng", quantity: 2, notes: "50% đường, ít đá", status: "COOKING" },
      { id: "i2", name: "Trà đào cam sả", quantity: 1, notes: "Bình thường", status: "PENDING" },
    ],
  },
  {
    id: "t2",
    orderNumber: "#013",
    tableName: "Bàn 04",
    elapsedMinutes: 8,
    items: [
      { id: "i3", name: "Cà phê Muối", quantity: 2, notes: "Nhiều kem", status: "PENDING" },
      { id: "i4", name: "Bánh mì chảo đặc biệt", quantity: 1, notes: "Trứng chín", status: "PENDING" },
    ],
  },
];
