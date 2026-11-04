import type { PosTable } from "@/features/pos/types";

// MOCK: thay bằng GET sơ đồ bàn của table-service và cập nhật realtime qua STOMP khi table-service sẵn sàng.
export const mockPosTables: PosTable[] = [
  { id: "1", name: "Bàn 01", area: "Tầng 1", status: "SERVING", guestCount: 4, totalAmount: 185000 },
  { id: "2", name: "Bàn 02", area: "Tầng 1", status: "AVAILABLE" },
  { id: "3", name: "Bàn 03", area: "Tầng 1", status: "AVAILABLE" },
  { id: "4", name: "Bàn 04", area: "Tầng 1", status: "SERVING", guestCount: 2, totalAmount: 95000 },
  { id: "5", name: "VIP 01", area: "Phòng VIP", status: "RESERVED" },
  { id: "6", name: "VIP 02", area: "Phòng VIP", status: "AVAILABLE" },
  { id: "7", name: "BC 01", area: "Ban công", status: "AVAILABLE" },
  { id: "8", name: "BC 02", area: "Ban công", status: "AVAILABLE" },
];
