import { useState } from "react";
import { Navigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { getSessionEpoch } from "@/shared/auth/session";
import { useAction } from "@/shared/lib/use-action";
import { formatDateTime, vietnamLocalTimeToIso } from "@/shared/lib/date-time";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { actions, activity, display, downloadActivity, unavailable, type Filters } from "./activity";

import { CancellationHistory } from "./CancellationHistory";

export function ActivityPage() {
  const claims = useSession()?.claims;
  if (claims?.role !== "OWNER") return <Navigate to="/admin/dashboard" replace />;
  if (!claims.branchId) return <p>Chọn chi nhánh để xem nhật ký.</p>;
  return <Sources key={getSessionEpoch()} />;
}

function Sources() {
  const [orders, select] = useState(false);
  return <>
    <nav aria-label="Nguồn nhật ký" className="cp4-actions">
      <button aria-pressed={!orders} onClick={() => select(false)}>Kho</button>
      <button aria-pressed={orders} onClick={() => select(true)}>Hủy món</button>
    </nav>
    <p>Sửa giá, hoàn tiền và đổi quyền chưa có trong nhật ký này.</p>
    {orders ? <CancellationHistory /> : <History />}
  </>;
}

function History() {
  const [filters, filter] = useState<Filters>({});
  const [page, turn] = useState(0);
  const action = useAction();
  const query = useQuery({
    queryKey: ["owner-activity", getSessionEpoch(), filters, page], gcTime: 0, retry: false,
    queryFn: ({ signal }) => activity(filters, page, signal),
  });
  const data = query.data;
  const busy = query.isFetching || action.busy;
  function navigate(next: number) {
    if (!data) return;
    filter({ ...filters, from: data.fromInclusive, to: data.toExclusive });
    turn(next);
  }
  return <section className="cp4-screen space-y-4">
    <h1 className="text-2xl font-bold">Nhật ký hoạt động</h1>
    <p>Chi nhánh hiện tại · 12 tháng gần nhất. Đã kết nối kiểm kê, cân bằng kho và xuất hủy.</p>
    <form onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const get = (key: string) => String(form.get(key) ?? "").trim() || undefined;
      const from = vietnamLocalTimeToIso(get("from"));
      const to = vietnamLocalTimeToIso(get("to"));
      if (from && to && from >= to) { action.setMessage("Thời điểm kết thúc phải sau thời điểm bắt đầu."); return; }
      action.setMessage("");
      const next = { actor: get("actor"), action: get("action"), from, to };
      if (!page && JSON.stringify(next) === JSON.stringify(filters)) void query.refetch();
      filter(next);
      turn(0);
    }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label>Mã nhân viên<input name="actor" placeholder="UUID nhân viên" pattern="[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}" /></label>
        <label>Thao tác<select name="action"><option value="">Tất cả</option>
          {Object.entries(actions).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select></label>
        <label>Từ lúc (GMT+7)<input type="datetime-local" name="from" /></label>
        <label>Đến trước (GMT+7)<input type="datetime-local" name="to" /></label>
        <button className="primary">Lọc nhật ký</button>
      </fieldset>
    </form>
    {action.message && <p role="status">{action.message}</p>}
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      query.isPaused ? <p role="alert">Chưa kết nối để đọc nhật ký.</p> :
      !data ? <p role="status">Đang đọc nhật ký…</p> : <>
        <button disabled={busy || !data.entries.length} onClick={() => void action.run(async signal => {
          const count = await downloadActivity({ ...filters, from: data.fromInclusive, to: data.toExclusive }, signal);
          action.setMessage("Đã xuất " + count + " bản ghi.");
        })}>{action.busy ? "Đang xuất…" : "Xuất CSV theo bộ lọc đã áp dụng"}</button>
        {!data.entries.length && <p>Không có bản ghi phù hợp.</p>}
        {data.entries.map(row => <details className="break-all rounded-lg border p-3" key={row.eventKey}>
          <summary className="cursor-pointer">
            {formatDateTime(row.occurredAt, true)} · {actions[row.action]} · Nhân viên {row.actorId}
          </summary>
          <p>Đối tượng {row.resourceId}</p>
          {row.detailId && <p>Dòng {row.detailId}</p>}
          <p>Thiết bị · {unavailable}</p>
          <p>Trước · {display(row.beforeValue)}</p>
          <p>Sau · {display(row.afterValue)}</p>
        </details>)}
        <div className="cp4-actions">
          <button disabled={busy || !page} onClick={() => navigate(page - 1)}>Trang trước</button>
          <span>Trang {page + 1}</span>
          <button disabled={busy || !data.hasMore} onClick={() => navigate(page + 1)}>Trang sau</button>
        </div>
      </>}
  </section>;
}
