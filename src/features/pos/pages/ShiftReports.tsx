import { StaffName } from "@/shared/ui/StaffName";
import { shortCode } from "@/shared/auth/useStaffNames";
import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { branchShifts, settle, type BranchShift, type Statement } from "@/features/pos/api/shift";
import { errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal, getSessionSnapshot } from "@/shared/auth/session";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { RequiredMark } from "@/shared/ui/RequiredMark";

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
      <p>Ca {shortCode(s.shiftId)} · {time(s.openedAt)} – {time(s.countedAt)}</p>
      <p>Người mở <StaffName id={s.openedBy} /> · Người chốt <StaffName id={s.closedBy} /></p>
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
  return <label><span>Thực đếm (₫){value === undefined && <RequiredMark />}</span><input required name="counted" inputMode="numeric" pattern="0|[1-9][0-9]{0,13}" maxLength={14} defaultValue={value} readOnly={value !== undefined} /></label>;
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
  const openCount = query.data?.filter(row => row.status === "OPEN").length ?? 0;
  const lockedCount = query.data?.filter(row => row.status === "LOCKED").length ?? 0;
  return <section className="cp4-panel">
    <div className="shift-panel-head">
      <h3>Ca tại chi nhánh</h3>
      <button disabled={busy || query.isFetching} onClick={() => void query.refetch()}>Tải lại danh sách ca</button>
    </div>
    {message && <p role="status" className="cp4-success">{message}</p>}
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> : !query.data ? <p>Đang tải ca…</p> : <>
      <div className="shift-kpi-grid" aria-label="Tổng quan ca chi nhánh">
        <div className="shift-kpi-card is-primary"><span className="shift-kpi-label">Tổng số ca</span><strong className="shift-kpi-value">{query.data.length}</strong></div>
        <div className="shift-kpi-card"><span className="shift-kpi-label">Đang mở</span><strong className="shift-kpi-value">{openCount}</strong></div>
        <div className={pending ? "shift-kpi-card is-warning" : "shift-kpi-card"}><span className="shift-kpi-label">Chờ duyệt lệch</span><strong className="shift-kpi-value">{pending ?? 0}</strong></div>
        <div className="shift-kpi-card"><span className="shift-kpi-label">Đã khóa sổ</span><strong className="shift-kpi-value">{lockedCount}</strong></div>
      </div>
      {!!pending && <p role="alert" className="cp4-error">{pending} ca cần duyệt chênh lệch</p>}
      {!query.data.length && <p style={{ color: "#64748b" }}>Chưa có ca tại chi nhánh.</p>}
      {query.data.map(row => <article key={shortCode(row.shiftId)} className="shift-item-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <strong>{row.label} · {statusName(row.status)}</strong>
          <span className={row.status === "OPEN" ? "shift-pill is-open" : row.status === "VARIANCE_REVIEW" ? "shift-pill is-warning" : "shift-pill is-locked"}>{statusName(row.status)}</span>
        </div>
        <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>{time(row.openedAt)} · Ca {shortCode(row.shiftId)} · Người mở <StaffName id={row.openedBy} /></p>
        {row.statement && <ShiftReport data={row.statement} status={row.status} />}
        {row.approvedBy && <p style={{ margin: 0, fontSize: 13 }}>Đã duyệt bởi <StaffName id={row.approvedBy} /> · {row.approvalReason}</p>}
        {((row.status === "OPEN" && row.openedBy !== actor) ||
          (row.status === "VARIANCE_REVIEW" && row.statement && row.statement.closedBy !== actor) ||
          (row.status === "CLOSED" && (row.approvedBy ?? row.statement?.closedBy) === actor)) &&
          <div><button className="primary" disabled={blocked} onClick={() => { select(row); warn(""); notify(""); }}>
            {row.status === "OPEN" ? "Chốt thay" : row.status === "CLOSED" ? "Tiếp tục khóa ca" : "Duyệt chênh lệch"}
          </button></div>}
      </article>)}
    </>}
    {selected && <Dialog title={(approve ? "Duyệt chênh lệch · " : "Chốt thay · ") + selected.label} busy={busy} onClose={() => select(undefined)}>
      <p>Ca {shortCode(selected.shiftId)}</p>
      {approve && selected.statement && <p>Chênh lệch {dong(selected.statement.variance)} · {selected.statement.note}</p>}
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          {!approve && <CountField value={selected.statement?.counted} />}
          <label><span>Lý do{selected.status !== "CLOSED" && <RequiredMark />}</span><input name="reason" required maxLength={1000} defaultValue={selected.status === "CLOSED" ? selected.approvalReason ?? selected.statement?.note : ""} readOnly={selected.status === "CLOSED"} /></label>
          <label><span>PIN đã đăng ký<RequiredMark /></span><input type="password" name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" /></label>
        </fieldset>
        {problem && <p role="alert">{problem}</p>}
        <button className="primary" disabled={blocked}>Xác nhận bằng PIN</button>
      </form>
    </Dialog>}
  </section>;
}
