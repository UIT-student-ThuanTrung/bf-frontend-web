import type { BackendTableStatus, DiningTableResponse } from "./api/table-api";

const labels: Record<BackendTableStatus, string> = {
  AVAILABLE: "Trống",
  OCCUPIED: "Có khách",
  BILLING: "Đang thanh toán",
  RESERVED: "Đã đặt",
};

export function tableStatusLabel(table: DiningTableResponse) {
  return table.isLocked ? "Đang khóa" : labels[table.status];
}
