import type { KitchenTicketItemResponse } from "./api/kds-api";

type Line = Pick<KitchenTicketItemResponse, "status" | "modified" | "alertAcknowledgedAt" | "cancelReason">;

const reasonLabels = new Map([
  ["CUSTOMER_CHANGED_MIND", "Khách đổi ý"],
  ["INPUT_ERROR", "Nhập sai"],
  ["OUT_OF_STOCK", "Hết món"],
  ["PREPARATION_ERROR", "Lỗi chế biến"],
  ["OTHER", "Khác"],
]);

export function lineStyle(item: Line) {
  if (item.status === "CANCELLED") return "border-red-300 bg-red-50";
  if (item.modified && !item.alertAcknowledgedAt) return "border-amber-300 bg-amber-50";
  return "border-slate-200 bg-slate-50";
}

export function ChangeNotice({ item }: { item: Line }) {
  const cancelled = item.status === "CANCELLED";
  if (!cancelled && !item.modified) return null;
  const reason = cancelled && item.cancelReason ? reasonLabels.get(item.cancelReason) : undefined;
  return (
    <p className={`text-sm font-semibold ${cancelled ? "text-red-800" : "text-amber-800"}`}>
      {cancelled ? "Đã hủy · Dừng chế biến" : "Đã sửa · Kiểm tra số lượng và ghi chú"}
      {reason && ` · ${reason}`}
      {item.alertAcknowledgedAt && <span className="block text-xs font-normal">Đã xác nhận cảnh báo</span>}
    </p>
  );
}
