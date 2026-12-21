import { MessageBox } from "@/shared/ui/MessageBox";
import { useRefundOrder } from "@/features/pos/api/refund";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSessionEpoch } from "@/shared/auth/session";
import { useAction } from "@/shared/lib/use-action";
import { formatDateTime, vietnamLocalTimeToIso } from "@/shared/lib/date-time";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { reasonLabels } from "@/shared/lib/cancellation-reasons";
import { unavailable } from "./activity";
import { CopyReference } from "@/shared/ui/CopyReference";
import { useActivityStaff } from "./use-activity-staff";
import { cancellations, delivery, downloadCancellations, reasonText, type ReportFilters } from "./cancellations";

function CancelledDish({ orderId, itemId }: { orderId: string; itemId: string }) {
  const order = useRefundOrder(orderId);
  const quote = order.data?.items?.find(item => item.orderItemId === itemId)?.quote;
  if (order.isPending) return <p role="status">Đang tra tên món…</p>;
  if (order.isError) return <p>Không tra được tên món. <button type="button" onClick={() => void order.refetch()}>Thử lại</button></p>;
  return <p>Món · {[quote?.productName, quote?.variantName].filter(Boolean).join(" · ") || unavailable}</p>;
}

export function CancellationHistory() {
  const staff = useActivityStaff();
  const [expanded, expand] = useState<Record<string, boolean>>({});
  const [filters, filter] = useState<ReportFilters>({});
  const [page, turn] = useState(0);
  const action = useAction();
  const query = useQuery({
    queryKey: ["owner-cancellations", getSessionEpoch(), filters, page], gcTime: 0, retry: false,
    queryFn: ({ signal }) => cancellations(filters, page, signal),
  });
  const data = query.data;
  const busy = query.isFetching || action.busy;
  function navigate(next: number) {
    if (!data) return;
    filter({ ...filters, from: data.fromInclusive, to: data.toExclusive });
    turn(next);
  }
  return <section className="cp4-screen space-y-4">
    <h1 className="text-2xl font-bold">Hủy món đã gửi bếp</h1>
    <p>Chi nhánh hiện tại · 12 tháng gần nhất. Theo sự kiện hủy của đơn hàng. Bếp tiếp nhận không xác nhận hao hụt.</p>
    <form onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const get = (key: string) => String(form.get(key) ?? "").trim() || undefined;
      const from = vietnamLocalTimeToIso(get("from"));
      const to = vietnamLocalTimeToIso(get("to"));
      if (from && to && from >= to) { action.setMessage("Thời điểm kết thúc phải sau thời điểm bắt đầu."); return; }
      action.setMessage("");
      const next = { actor: get("actor"), reason: get("reason"), from, to };
      if (!page && JSON.stringify(next) === JSON.stringify(filters)) void query.refetch();
      filter(next);
      turn(0);
    }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label>Nhân viên<select name="actor"><option value="">Tất cả</option>
          {[...staff.names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>{staff.isError && <small>Chưa tải được danh sách nhân viên.</small>}</label>
        <label>Lý do<select name="reason"><option value="">Tất cả</option>
          {Array.from(reasonLabels).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select></label>
        <label>Từ lúc (GMT+7)<input type="datetime-local" name="from" /></label>
        <label>Đến trước (GMT+7)<input type="datetime-local" name="to" /></label>
        <button className="primary">Lọc hủy món</button>
      </fieldset>
    </form>
    {action.message && <MessageBox>{action.message}</MessageBox>}
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      query.isPaused ? <p role="alert">Chưa kết nối để đọc nhật ký.</p> :
      !data ? <p role="status">Đang đọc nhật ký…</p> : <>
        <button disabled={busy || !data.entries.length} onClick={() => void action.run(async signal => {
          const count = await downloadCancellations({ ...filters, from: data.fromInclusive, to: data.toExclusive }, signal);
          action.setMessage("Đã xuất " + count + " bản ghi.");
        })}>{action.busy ? "Đang xuất…" : "Xuất CSV theo bộ lọc đã áp dụng"}</button>
        {!data.entries.length && <p>Không có bản ghi phù hợp.</p>}
        {data.entries.map(row => <details className="break-all rounded-lg border p-3" key={row.eventId}
          onToggle={event => {
            const open = event.currentTarget.open;
            expand(current => ({ ...current, [row.eventId]: open }));
          }}>
          <summary className="cursor-pointer">
            {formatDateTime(row.occurredAt, true)} · {reasonText(row.reason)} · {staff.names.get(row.actorId) ?? "Chưa xác định nhân viên"}
          </summary>
          <CopyReference value={row.orderId} label="Sao chép mã tra cứu đơn" />
          {row.itemId && <CopyReference value={row.itemId} label="Sao chép mã dòng món" />}
          {expanded[row.eventId] && row.itemId && <CancelledDish orderId={row.orderId} itemId={row.itemId} />}
          <p>{delivery(row.kitchenAcknowledged)}</p>
          <p>Trước · {unavailable}</p>
          <p>Sau · Đã ghi nhận hủy</p>
          <p>Chế biến, người duyệt, thiết bị và hao hụt · {unavailable}</p>
        </details>)}
        <div className="cp4-actions">
          <button disabled={busy || !page} onClick={() => navigate(page - 1)}>Trang trước</button>
          <span>Trang {page + 1}</span>
          <button disabled={busy || !data.hasMore} onClick={() => navigate(page + 1)}>Trang sau</button>
        </div>
      </>}
  </section>;
}
