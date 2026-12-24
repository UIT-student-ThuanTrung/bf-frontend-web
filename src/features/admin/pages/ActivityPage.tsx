import { MessageBox } from "@/shared/ui/MessageBox";
import { roleName } from "@/shared/auth/useStaffNames";
import { useState } from "react";
import { Navigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { getSessionEpoch } from "@/shared/auth/session";
import { useAction } from "@/shared/lib/use-action";
import { formatDateTime, vietnamLocalTimeToIso } from "@/shared/lib/date-time";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { actions, posActions, authActions, priceActions, actionLabels, activity, display, downloadActivity, type Filters } from "./activity";
import { CopyReference } from "@/shared/ui/CopyReference";
import { useActivityStaff } from "./use-activity-staff";

import { CancellationHistory } from "./CancellationHistory";

export function ActivityPage() {
  const claims = useSession()?.claims;
  if (claims?.role !== "OWNER") return <Navigate to="/admin/dashboard" replace />;
  if (!claims.branchId) return <p>Chọn chi nhánh để xem nhật ký.</p>;
  return <Sources key={getSessionEpoch()} />;
}

function Sources() {
  const [source, select] = useState("inventory");
  const tabs = [
    { id: "inventory", label: "Kho" },
    { id: "cancel", label: "Hủy món" },
    { id: "pos", label: "Hoàn tiền và phê duyệt" },
    { id: "prices", label: "Giá bán" },
    { id: "auth", label: "Tài khoản và thiết bị" },
  ] as const;
  return <div className="space-y-4">
    <nav aria-label="Nguồn nhật ký" className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-sm gap-1">
      {tabs.map(tab => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={source === tab.id}
          onClick={() => select(tab.id)}
          className={source === tab.id
            ? "rounded-lg bg-[#0070F4] px-4 py-2 text-sm font-semibold text-white shadow-sm"
            : "rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"}
        >{tab.label}</button>
      ))}
    </nav>
    <p className="text-xs text-slate-500">Nhật ký chưa có lịch sử đổi PIN. Một số thao tác chưa có thông tin thiết bị.</p>
    {source === "cancel" ? <CancellationHistory /> : <History key={source} prices={source === "prices"} auth={source === "auth"} pos={source === "pos"} />}
  </div>;
}

function History({ prices, auth, pos }: { prices: boolean; auth: boolean; pos: boolean }) {
  const staff = useActivityStaff();
  const [filters, filter] = useState<Filters>({ prices, auth, pos });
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
  return <section className="cp4-screen space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Nhật ký hoạt động</h1>
        <p className="mt-1 text-sm text-slate-500">Chi nhánh hiện tại · 12 tháng gần nhất. {prices ? "Giá sản phẩm và biến thể. Khi đặt hoặc gỡ giá riêng, phía không có giá riêng dùng giá gốc." : auth ? "Nhân viên, quyền theo vai trò và thiết bị POS." : pos
          ? "Mỗi khoản hoàn hiển thị riêng. Với phê duyệt, lọc theo người duyệt."
          : "Đã kết nối kiểm kê, cân bằng kho và xuất hủy."}</p>
      </div>
      {data && (
        <button disabled={busy || !data.entries.length} onClick={() => void action.run(async signal => {
          const count = await downloadActivity({ ...filters, from: data.fromInclusive, to: data.toExclusive }, signal);
          action.setMessage("Đã xuất " + count + " bản ghi.");
        })}>{action.busy ? "Đang xuất…" : "Xuất CSV theo bộ lọc đã áp dụng"}</button>
      )}
    </div>
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const get = (key: string) => String(form.get(key) ?? "").trim() || undefined;
      const from = vietnamLocalTimeToIso(get("from"));
      const to = vietnamLocalTimeToIso(get("to"));
      if (from && to && from >= to) { action.setMessage("Thời điểm kết thúc phải sau thời điểm bắt đầu."); return; }
      action.setMessage("");
      const next = { prices, auth, pos, actor: get("actor"), action: get("action"), from, to };
      if (!page && JSON.stringify(next) === JSON.stringify(filters)) void query.refetch();
      filter(next);
      turn(0);
    }}>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 items-end !border-0 !p-0 !shadow-none">
        <label>Nhân viên<select name="actor"><option value="">Tất cả</option>
          {[...staff.names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>{staff.isError && <small>Chưa tải được danh sách nhân viên.</small>}</label>
        <label>Thao tác<select name="action"><option value="">Tất cả</option>
          {Object.entries(prices ? priceActions : auth ? authActions : pos ? posActions : actions).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select></label>
        <label>Từ lúc (GMT+7)<input type="datetime-local" name="from" /></label>
        <label>Đến trước (GMT+7)<input type="datetime-local" name="to" /></label>
        <button className="primary">Lọc nhật ký</button>
      </fieldset>
    </form>
    {action.message && <MessageBox>{action.message}</MessageBox>}
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      query.isPaused ? <p role="alert" className="cp4-error">Chưa kết nối để đọc nhật ký.</p> :
      !data ? <p role="status" className="text-sm text-slate-500">Đang đọc nhật ký…</p> : <>
        {!data.entries.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Không có bản ghi phù hợp.</div>}
        <div className="space-y-2.5">
          {data.entries.map(row => <details className="break-all rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300" key={row.eventKey}>
            <summary className="flex flex-wrap items-center gap-2 cursor-pointer text-sm font-medium text-slate-800 list-none">
              <span className={`h-2 w-2 shrink-0 rounded-full ${/CANCEL|DELETE|REVOKE|VOID/i.test(row.action) ? "bg-rose-500" : /APPROV|DISCOUNT|PRICE/i.test(row.action) ? "bg-amber-500" : "bg-blue-500"}`} aria-hidden="true" />
              <span>{formatDateTime(row.occurredAt, true)} · {actionLabels[row.action]} · {staff.names.get(row.actorId) ?? "Chưa xác định nhân viên"}</span>
            </summary>
            <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 text-sm text-slate-700 sm:grid-cols-2">
              {staff.names.has(row.resourceId) && <p>Đối tượng · {staff.names.get(row.resourceId)}</p>}
              <CopyReference value={row.resourceId} label="Sao chép mã đối tượng" />
              {row.detailId && <CopyReference value={row.detailId} label="Sao chép mã dòng" />}
              {row.requesterId && <p>Người yêu cầu · {staff.names.get(row.requesterId) ?? "Chưa xác định"}</p>}
              {row.amount != null && <p>Số tiền hoàn · {row.amount.toLocaleString("vi-VN")} đ</p>}
              {row.deviceId ? <CopyReference value={row.deviceId} label="Sao chép mã thiết bị" /> : <p>Thiết bị · Chưa có dữ liệu</p>}
              <p className="sm:col-span-2 rounded-lg bg-slate-50 p-2.5">Trước · {roleName(display(row.beforeValue))}</p>
              <p className="sm:col-span-2 rounded-lg bg-emerald-50/60 p-2.5">Sau · {roleName(display(row.afterValue))}</p>
            </div>
          </details>)}
        </div>
        <div className="cp4-actions">
          <button disabled={busy || !page} onClick={() => navigate(page - 1)}>Trang trước</button>
          <span className="text-sm font-medium text-slate-600">Trang {page + 1}</span>
          <button disabled={busy || !data.hasMore} onClick={() => navigate(page + 1)}>Trang sau</button>
        </div>
      </>}
  </section>;
}
