import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { branchShifts, settle, type BranchShift, type Statement } from "@/features/pos/api/shift";
import { errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal, getSessionSnapshot } from "@/shared/auth/session";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";

export function dong(amount: string) {
  return BigInt(amount).toLocaleString("vi-VN") + " ₫";
}
export function statusName(status: string) {
  switch (status) {
    case "LOCKED": return "Đã khóa";
    case "CLOSED": return "Chờ khóa ca";
    case "VARIANCE_REVIEW": return "Chờ duyệt chênh lệch";
    default: return "Đang mở";
  }
}
const time = (date: string) => new Date(date).toLocaleString("vi-VN");
export function ShiftReport({ data: s, status }: { data: Statement; status: string }) {
  const ref = useRef<HTMLDivElement>(null);
  function print() {
    const report = ref.current;
    if (!report) return;
    report.classList.add("print-shift");
    try { window.print(); } finally { report.classList.remove("print-shift"); }
  }
  return <details>
    <summary>Biên bản · {s.label} · {time(s.countedAt)} · {statusName(status)}</summary>
    <div ref={ref} className="shift-report">
      <h3>{s.label} · {statusName(status)}</h3>
      <p>Ca {s.shiftId} · {time(s.openedAt)} – {time(s.countedAt)}</p>
      <p>Người mở {s.openedBy} · Người chốt {s.closedBy}</p>
      <p>Tổng đơn {s.orders} · Đơn hủy {s.cancelled}</p>
      <p>{s.dineInOrders != null && s.takeawayOrders != null
        ? `Tại bàn ${s.dineInOrders} · Mang đi ${s.takeawayOrders}`
        : "Chưa có dữ liệu phân loại"}</p>
      <p>Giao hàng · Chưa hỗ trợ</p>
      <dl>{[["Đầu ca",s.opening],["Thu tiền mặt",s.income],["Chi tiền mặt",s.expense],
        ["Kỳ vọng",s.expected],["Thực đếm",s.counted],["Chênh lệch",s.variance],
        ["Bán hàng tiền mặt",s.cash],["VietQR",s.vietqr],["Thẻ",s.card],["Ví / khác",s.other],
        ["Giảm giá",s.discounts],["Hoàn tiền",s.refunds]].map(([name,value]) =>
          <div key={name}><dt>{name}</dt><dd>{dong(value)}</dd></div>)}</dl>
      {s.note && <p>Giải trình · {s.note}</p>}
    </div>
    <button onClick={print}>In biên bản</button>
  </details>;
}

export function CountField({ value }: { value?: string }) {
  return <label>Thực đếm (₫)<input required name="counted" inputMode="numeric" pattern="0|[1-9][0-9]{0,13}" maxLength={14} defaultValue={value} readOnly={value !== undefined} /></label>;
}

export function BranchShifts({ disabled }: { disabled: boolean }) {
  const actor = getSessionSnapshot()?.claims.subject;
  const query = useQuery({ queryKey: ["branch-shifts", getSessionEpoch()], queryFn: ({ signal }) => branchShifts(signal), retry: false, refetchInterval: 30000 });
  const [selected, select] = useState<BranchShift>();
  const [busy, setBusy] = useState(false);
  const [problem, warn] = useState("");
  const [message, notify] = useState("");
  const lock = useRef(false);
  const blocked = disabled || busy || query.isFetching || query.isError;
  const pending = query.data?.filter(row => row.status === "VARIANCE_REVIEW").length;
  const approve = selected?.status === "VARIANCE_REVIEW" || !!selected?.approvedBy;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || lock.current || blocked || !navigator.onLine) return;
    const data = new FormData(e.currentTarget);
    const reason = String(data.get("reason") ?? "").trim();
    if (!reason) return warn("Vui lòng ghi lý do.");
    const pin = e.currentTarget.querySelector<HTMLInputElement>('input[name="pin"]');
    if (!pin) return;
    const body = { shiftId: selected.shiftId, reason, pin: pin.value, counted: approve ? undefined : String(data.get("counted")) };
    pin.value = "";
    const signal = getSessionSignal();
    lock.current = true; setBusy(true); warn("");
    try {
      const result = await settle(body, signal);
      if (!signal.aborted) { select(undefined); notify(selected.label + " · " + statusName(result.status)); }
    } catch (error) {
      if (!signal.aborted) warn(errorMessage(error));
    } finally {
      if (!signal.aborted) await query.refetch();
      lock.current = false; setBusy(false);
    }
  }
  return <section className="cp4-panel">
    <h3>Ca tại chi nhánh</h3>
    <button disabled={busy || query.isFetching} onClick={() => void query.refetch()}>Tải lại danh sách ca</button>
    {message && <p role="status">{message}</p>}
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> : !query.data ? <p>Đang tải ca…</p> : <>
      {!!pending && <p role="alert">{pending} ca cần duyệt chênh lệch</p>}
      {!query.data.length && <p>Chưa có ca tại chi nhánh.</p>}
      {query.data.map(row => <article key={row.shiftId}>
        <strong>{row.label} · {statusName(row.status)}</strong>
        <p>{time(row.openedAt)} · Ca {row.shiftId} · Người mở {row.openedBy}</p>
        {row.statement && <ShiftReport data={row.statement} status={row.status} />}
        {row.approvedBy && <p>Đã duyệt bởi {row.approvedBy} · {row.approvalReason}</p>}
        {((row.status === "OPEN" && row.openedBy !== actor) ||
          (row.status === "VARIANCE_REVIEW" && row.statement && row.statement.closedBy !== actor) ||
          (row.status === "CLOSED" && (row.approvedBy ?? row.statement?.closedBy) === actor)) &&
          <button disabled={blocked} onClick={() => { select(row); warn(""); notify(""); }}>
            {row.status === "OPEN" ? "Chốt thay" : row.status === "CLOSED" ? "Tiếp tục khóa ca" : "Duyệt chênh lệch"}
          </button>}
      </article>)}
    </>}
    {selected && <Dialog title={(approve ? "Duyệt chênh lệch · " : "Chốt thay · ") + selected.label} busy={busy} onClose={() => select(undefined)}>
      <p>Ca {selected.shiftId}</p>
      {approve && selected.statement && <p>Chênh lệch {dong(selected.statement.variance)} · {selected.statement.note}</p>}
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          {!approve && <CountField value={selected.statement?.counted} />}
          <label>Lý do<input name="reason" required maxLength={1000} defaultValue={selected.status === "CLOSED" ? selected.approvalReason ?? selected.statement?.note : ""} readOnly={selected.status === "CLOSED"} /></label>
          <label>PIN đã đăng ký<input type="password" name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" /></label>
        </fieldset>
        {problem && <p role="alert">{problem}</p>}
        <button className="primary" disabled={blocked}>Xác nhận bằng PIN</button>
      </form>
    </Dialog>}
  </section>;
}
