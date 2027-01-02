import { MessageBox } from "@/shared/ui/MessageBox";
import { StaffName } from "@/shared/ui/StaffName";
import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { branchShifts, settle, type BranchShift, type Statement } from "@/features/pos/api/shift";
import { errorMessage } from "@/shared/api/client";
import { getSessionEpoch, getSessionSignal, getSessionSnapshot } from "@/shared/auth/session";
import { AlertTriangle, CircleDot, Layers, Lock } from "lucide-react";
import { CurrencyInput } from "@/shared/ui/CurrencyInput";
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
  const varianceAmount = BigInt(s.variance);
  const isMatched = varianceAmount === 0n;
  function print() {
    const report = ref.current;
    if (!report) return;
    report.classList.add("print-shift");
    try { window.print(); } finally { report.classList.remove("print-shift"); }
  }
  return <details>
    <summary className="shift-report-summary">
      <span>Biên bản · {s.label} · {time(s.countedAt)} · {statusName(status)}</span>
      <span className="shift-report-meta">
        <span className="shift-pill is-locked">Thực đếm {dong(s.counted)}</span>
        <span className={isMatched ? "shift-pill is-open" : "shift-pill is-warning"}>
          {isMatched ? "Khớp 0 ₫" : "Lệch " + dong(s.variance)}
        </span>
      </span>
    </summary>
    <div ref={ref} className="shift-report">
      <h3>{s.label} · {statusName(status)}</h3>
      <p>Mở ca {time(s.openedAt)} · Chốt ca {time(s.countedAt)}</p>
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
  const [raw, setRaw] = useState(value ?? "");
  const cleanDigits = (value !== undefined ? value : raw).replace(/[^0-9]/g, "");
  return (
    <div className="grid gap-1 text-xs font-semibold text-slate-700">
      <label htmlFor="shift-counted">
        Thực đếm (₫){value === undefined && <RequiredMark />}
      </label>
      <input type="hidden" name="counted" value={cleanDigits} />
      <CurrencyInput
        id="shift-counted"
        required
        allowEmpty
        value={value !== undefined ? value : raw}
        readOnly={value !== undefined}
        onTextChange={(digits) => setRaw(digits)}
        onValueChange={() => undefined}
      />
    </div>
  );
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
    const rawCounted = String(data.get("counted") ?? "").replace(/[^0-9]/g, "");
    const body = { shiftId: selected.shiftId, reason, pin: pin.value, counted: approve ? undefined : rawCounted };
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
    {message && <MessageBox tone="success">{message}</MessageBox>}
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> : !query.data ? <p>Đang tải ca…</p> : <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Tổng quan ca chi nhánh">
        <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-blue-700">Tổng số ca</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <strong className="mt-1.5 block text-2xl font-bold tabular-nums text-slate-900">{query.data.length}</strong>
        </div>
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">Đang mở</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <strong className="mt-1.5 block text-2xl font-bold tabular-nums text-emerald-900">{openCount}</strong>
        </div>
        <div
          className={`rounded-xl border p-3.5 ${
            pending ? "border-amber-300 bg-amber-50" : "border-amber-200/70 bg-amber-50/40"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-amber-800">Chờ duyệt lệch</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <strong className="mt-1.5 block text-2xl font-bold tabular-nums text-amber-900">{pending ?? 0}</strong>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Đã khóa sổ</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-200/80 text-slate-600">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <strong className="mt-1.5 block text-2xl font-bold tabular-nums text-slate-900">{lockedCount}</strong>
        </div>
      </div>
      {!!pending && <p role="alert" className="cp4-error">{pending} ca cần duyệt chênh lệch</p>}
      {!query.data.length && <p style={{ color: "#64748b" }}>Chưa có ca tại chi nhánh.</p>}
      <div className="max-h-[54vh] space-y-3 overflow-y-auto pr-1">
      {query.data.map(row => <article key={row.shiftId} className="shift-item-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <strong>{row.label} · {statusName(row.status)}</strong>
          <span className={row.status === "OPEN" ? "shift-pill is-open" : row.status === "VARIANCE_REVIEW" ? "shift-pill is-warning" : "shift-pill is-locked"}>{statusName(row.status)}</span>
        </div>
        <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>Mở ca lúc {time(row.openedAt)} · Người mở <StaffName id={row.openedBy} /></p>
        {row.statement && <ShiftReport data={row.statement} status={row.status} />}
        {row.approvedBy && <p style={{ margin: 0, fontSize: 13 }}>Đã duyệt bởi <StaffName id={row.approvedBy} /> · {row.approvalReason}</p>}
        {((row.status === "OPEN" && row.openedBy !== actor) ||
          (row.status === "VARIANCE_REVIEW" && row.statement && row.statement.closedBy !== actor) ||
          (row.status === "CLOSED" && (row.approvedBy ?? row.statement?.closedBy) === actor)) &&
          <div><button className="primary" disabled={blocked} onClick={() => { select(row); warn(""); notify(""); }}>
            {row.status === "OPEN" ? "Chốt thay" : row.status === "CLOSED" ? "Tiếp tục khóa ca" : "Duyệt chênh lệch"}
          </button></div>}
      </article>)}
      </div>
    </>}
    {selected && <Dialog title={(approve ? "Duyệt chênh lệch · " : "Chốt thay · ") + selected.label} busy={busy} onClose={() => select(undefined)}>
      <p>{selected.label} · Mở lúc {time(selected.openedAt)}</p>
      {approve && selected.statement && <p>Chênh lệch {dong(selected.statement.variance)} · {selected.statement.note}</p>}
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          {!approve && <CountField value={selected.statement?.counted} />}
          <label><span>Lý do{selected.status !== "CLOSED" && <RequiredMark />}</span><input name="reason" required maxLength={1000} defaultValue={selected.status === "CLOSED" ? selected.approvalReason ?? selected.statement?.note : ""} readOnly={selected.status === "CLOSED"} /></label>
          <label><span>PIN đã đăng ký<RequiredMark /></span><input type="password" name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" /></label>
        </fieldset>
        {problem && <MessageBox tone="error">{problem}</MessageBox>}
        <button className="primary" disabled={blocked}>Xác nhận bằng PIN</button>
      </form>
    </Dialog>}
  </section>;
}
