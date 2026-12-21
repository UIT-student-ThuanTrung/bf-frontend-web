import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRefundOrder, type RefundOrder } from "@/features/pos/api/refund";
import { getSessionEpoch } from "@/shared/auth/session";
import { shortCode, useStaffNames } from "@/shared/auth/useStaffNames";
import { formatDateTime } from "@/shared/lib/date-time";
import { CopyReference } from "@/shared/ui/CopyReference";
import { cancellations, delivery, reasonText } from "./cancellations";

type Entry = Awaited<ReturnType<typeof cancellations>>["entries"][number];
const size = 5;
const statuses = {
  DRAFT: "Nháp", PENDING: "Đang xử lý", CANCELLED: "Đã hủy", PAID: "Đã thanh toán",
  REFUNDED: "Đã hoàn tiền", PARTIALLY_REFUNDED: "Đã hoàn một phần",
};
const button = "rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium text-blue-800 disabled:opacity-50";

function dish(line: NonNullable<RefundOrder["items"]>[number]) {
  return line.quote.productName
    ? [line.quote.productName, line.quote.variantName].filter(Boolean).join(" · ")
    : "Chưa có tên món";
}

function OrderLine({ row }: { row: Entry }) {
  const order = useRefundOrder(row.orderId);
  if (order.isPaused) return <p>Đang ngoại tuyến.</p>;
  if (order.isError) return <p role="alert">Không đọc được đơn. <button className={button}
    onClick={() => void order.refetch()}>Thử lại đơn</button></p>;
  if (!order.data) return <p role="status">Đang tra món trong đơn…</p>;
  const { items, status, createdAt } = order.data;
  const line = items?.find(item => item.orderItemId === row.itemId);
  return <>
    <h4 className="font-semibold text-slate-950">{line ? dish(line) + " × " + line.quantity : "Chưa xác định được dòng món đã hủy"}</h4>
    <details>
      <summary className="cursor-pointer py-1 font-medium text-blue-800">Xem đơn {shortCode(row.orderId)}</summary>
      <div className="mt-1 space-y-2 rounded-lg bg-slate-50 p-3">
        <p>Tạo lúc {formatDateTime(createdAt)} · {statuses[status]}</p>
        {items?.map(item => <p key={item.orderItemId}>
          {dish(item)} × {item.quantity}{item === line && <strong className="text-amber-900"> · Lượt hủy này</strong>}
        </p>)}
        <CopyReference value={row.orderId} label="Sao chép mã tra cứu đơn" />
      </div>
    </details>
  </>;
}

export function DashboardCancellations({ day, branch }: { day: string; branch: string }) {
  const [page, setPage] = useState(0);
  const { names, loading } = useStaffNames();
  const start = Date.parse(day + "T00:00:00+07:00");
  const end = start + 86400000;
  // The journal returns 50 events. Resolve only the orders visible on this page.
  const offset = (page * size) % 50;
  const batch = Math.floor(page * size / 50);
  const query = useQuery({
    queryKey: ["dashboard-cancellations", getSessionEpoch(), branch, day, batch],
    retry: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      const data = await cancellations({ from: new Date(start).toISOString(), to: new Date(end).toISOString() }, batch, signal);
      if (data.branchId !== branch || Date.parse(data.fromInclusive) !== start || Date.parse(data.toExclusive) !== end ||
        data.entries.some(e => Date.parse(e.occurredAt) < start || Date.parse(e.occurredAt) >= end)) {
        throw new Error("Sai phạm vi nhật ký.");
      }
      return data;
    },
  });
  if (query.isPaused) return <p>Đang ngoại tuyến.</p>;
  if (query.isError) return <p role="alert">Không tải được nhật ký hủy món. <button className={button}
    onClick={() => void query.refetch()}>Thử lại nhật ký</button></p>;
  if (!query.data) return <p role="status">Đang tải các lượt hủy…</p>;
  const { entries, hasMore } = query.data;
  const visible = entries.slice(offset, offset + size);
  const next = offset + size < entries.length || (entries.length === 50 && hasMore);
  return <div className="mt-3 space-y-3">
    <p>Nhật ký ngày {day.split("-").reverse().join("/")} gồm cả yêu cầu hủy đã được bếp xác nhận nên có thể khác số lượt trên thẻ.</p>
    {!visible.length && <p>Không có lượt hủy trên trang này.</p>}
    {visible.map(row => <article key={row.eventId} className="space-y-1 rounded-lg border border-slate-200 bg-white p-3 [overflow-wrap:anywhere]">
      <p className="text-xs text-slate-600">{formatDateTime(row.occurredAt, true)} · Đơn {shortCode(row.orderId)}</p>
      <OrderLine row={row} />
      <p>Người hủy · <strong>{names.get(row.actorId) || (loading ? "Đang tải…" : "Chưa rõ nhân viên")}</strong></p>
      <p>Lý do · {reasonText(row.reason)}</p>
      <p className="text-xs text-slate-600">{delivery(row.kitchenAcknowledged)}</p>
    </article>)}
    {(page > 0 || next) && <div className="flex flex-wrap items-center justify-between gap-2">
      <button className={button} disabled={!page} onClick={() => setPage(page - 1)}>Trang trước</button>
      <span>Trang {page + 1}</span>
      <button className={button} disabled={!next} onClick={() => setPage(page + 1)}>Trang sau</button>
    </div>}
  </div>;
}
