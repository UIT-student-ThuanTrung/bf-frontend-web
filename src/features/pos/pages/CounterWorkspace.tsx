import { ClosingOrders, isOrderConflict } from "./ClosingOrders";
import { LogoutConfirmation } from "@/shared/auth/StaffAccount";
import { MessageBox } from "@/shared/ui/MessageBox";
import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { closing, counter, reports, settle, type Opening, type Count } from "@/features/pos/api/shift";
import { ApiError, errorMessage } from "@/shared/api/client";
import { useLogout } from "@/shared/auth/useLogout";
import { getSessionEpoch, getSessionSignal, getSessionSnapshot } from "@/shared/auth/session";
import { Pagination, ReadError } from "@/shared/ui/ReadFeedback";
import { RequiredMark } from "@/shared/ui/RequiredMark";
import { CountField, dong, ShiftReport, statusName } from "./ShiftReports";

export function CounterWorkspace({ device, disabled }: { device: string; disabled: boolean }) {
  const [confirmExit, setConfirmExit] = useState(false);
  const { logout, pending } = useLogout("/device/login");
  const key = ["drawer", getSessionEpoch(), device];
  const state = useQuery({ queryKey: key, queryFn: ({ signal }) => counter(device, signal), retry: false, staleTime: 0 });
  const history = useQuery({ queryKey: [...key, "history"], queryFn: ({ signal }) => reports(device, signal), retry: false, staleTime: 0 });
  const [checking, check] = useState("");
  const [amount, setAmount] = useState("");
  const [message, notify] = useState("");
  const [problem, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, hold] = useState<Opening | Count>();
  const [showOlderReports, setShowOlderReports] = useState(false);
  const [olderPage, setOlderPage] = useState(0);
  const lock = useRef(false);
  const row = state.data;
  const preview = useQuery({ queryKey: [...key, "closing", checking], enabled: !!checking && row?.shiftId === checking && row.status === "OPEN",
    queryFn: ({ signal }) => closing(checking, signal), refetchOnWindowFocus: false, retry: false, staleTime: 0 });
  const blocked = disabled || busy || state.isFetching || state.isError || !row;
  const discrepancy = !!amount && row?.suggestedCash != null && row.suggestedCash !== amount;
  const last = history.data?.find(item => item.statement.shiftId === row?.shiftId)?.statement;
  async function refresh() { await Promise.all([state.refetch(), history.refetch()]); }
  async function submit(body: Opening | Count) {
    if (lock.current || !navigator.onLine || disabled) return;
    lock.current = true; setBusy(true); warn(""); notify("");
    const signal = getSessionSignal();
    try {
      const result = "operationId" in body ? await counter(device, signal, body) : await settle(body, signal);
      if (signal.aborted) return;
      notify(result.status === "OPEN" ? "Đã mở ca." : statusName(result.status));
      hold(undefined); check(""); setAmount("");
      await refresh();
    } catch (error) {
      if (signal.aborted) return;
      if ("shiftId" in body && checking === body.shiftId && isOrderConflict(error)) {
        hold(undefined);
        await preview.refetch();
        return;
      }
      warn(errorMessage(error));
      if (error instanceof ApiError && [400,403,409,422].includes(error.status)) {
        hold(undefined); await refresh();
      } else hold(body);
    } finally { lock.current = false; setBusy(false); }
  }
  function enter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (blocked || retry || !row) return;
    const data = new FormData(e.currentTarget);
    const note = String(data.get("note") ?? "").trim() || undefined;
    if (row.status === "IDLE") {
      if (discrepancy && !note) return warn("Giải thích chênh lệch tiền đầu ca.");
      void submit({ amount, operationId: crypto.randomUUID(), note });
    } else if (row.shiftId === checking && preview.data && !preview.isError && !preview.isFetching) {
      void submit({ shiftId: checking, counted: String(data.get("counted")), note });
    }
  }
  return <section className="cp4-panel">
    <div className="shift-panel-head">
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h3>Két của tôi</h3>
        {row && <span className={row.status === "OPEN" ? "shift-pill is-open" : row.status === "VARIANCE_REVIEW" ? "shift-pill is-warning" : "shift-pill is-locked"}>{row.status === "IDLE" ? "Sẵn sàng mở ca" : row.status === "OCCUPIED" ? "Quầy đang bận" : statusName(row.status)}</span>}
      </div>
      <button disabled={busy || state.isFetching} onClick={() => void refresh()}>Cập nhật ca</button>
    </div>
    {message && <MessageBox tone="success">{message}</MessageBox>}
    {problem && <MessageBox tone="error">{problem}</MessageBox>}
    {retry ? <button disabled={busy || disabled} onClick={() => void submit(retry)}>Gửi lại đúng yêu cầu</button> :
      state.isError ? <ReadError error={state.error} retry={() => void refresh()} /> : !row ? <p>Đang kiểm tra ca…</p> : <>
        {row.status === "IDLE" && (row.configured ? <>
          <p>{row.suggestedCash == null ? "Chưa có số đếm ca trước." : "Ca trước còn " + dong(row.suggestedCash)}</p>
          <form className="!flex flex-wrap items-end gap-3" onSubmit={enter}>
            <label className="min-w-[180px] flex-1"><span>Tiền đầu ca (₫)<RequiredMark /></span><input required value={amount} onChange={e => setAmount(e.target.value)} inputMode="numeric" pattern="0|[1-9][0-9]{0,13}" maxLength={14} disabled={blocked} /></label>
            <label className="min-w-[220px] flex-[1.5]"><span>Ghi chú đầu ca{discrepancy && <RequiredMark />}</span><input name="note" required={discrepancy} maxLength={1000} disabled={blocked} /></label>
            <button className="primary !w-auto shrink-0" disabled={blocked}>Mở ca</button>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 text-sm text-slate-600">
            <p>Để bàn giao sau khi khóa ca, đăng xuất để người nhận đăng nhập và mở ca mới.</p>
            <button disabled={blocked || pending} onClick={() => setConfirmExit(true)}>Đăng xuất bàn giao</button>
        {confirmExit && <LogoutConfirmation logout={logout} loggingOut={pending} disabled={blocked} close={() => setConfirmExit(false)} />}
          </div>
        </> : <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">Quản lý cần cấu hình ca trước khi mở.</p>)}
        {row.status === "OCCUPIED" && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">Quầy đang có ca của nhân viên khác.</p>}
        {(row.status === "PREPARED" || row.status === "OPENING") && row.shiftId && row.openingCash &&
          <button disabled={blocked} onClick={() => { if (row.shiftId && row.openingCash) void submit({ operationId: row.shiftId, amount: row.openingCash, note: row.openingNote }); }}>Tiếp tục mở ca · {dong(row.openingCash)}</button>}
        {row.status === "VARIANCE_REVIEW" && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">Chờ quản lý duyệt chênh lệch trước khi bàn giao.</p>}
        {row.status === "CLOSED" && (last && last.closedBy === getSessionSnapshot()?.claims.subject ?
          <button disabled={blocked} onClick={() => void submit({ shiftId: last.shiftId, counted: last.counted, note: last.note })}>Tiếp tục khóa ca</button> : <p>Chờ quản lý hoàn tất khóa ca.</p>)}
        {row.status === "OPEN" && row.shiftId && <>
          <p>Ca đang mở</p>
          {checking !== row.shiftId ? <button className="primary" disabled={blocked} onClick={() => { check(row.shiftId ?? ""); warn(""); notify(""); }}>Chốt ca / Bàn giao</button> : <>
            {preview.isError && isOrderConflict(preview.error) ?
              <ClosingOrders key={preview.errorUpdatedAt} shift={checking} error={preview.error} disabled={blocked || preview.isFetching}
                retry={() => void preview.refetch()} /> : preview.isError ? <ReadError error={preview.error} retry={() => void preview.refetch()} /> : !preview.data ? <p>Đang kiểm tra đơn treo…</p> : <>
              <p>{preview.data.blind ? "Chốt mù · Nhập số đếm trước khi xem đối soát." : preview.data.expectedCash != null && "Kỳ vọng " + dong(preview.data.expectedCash)}</p>
              <form onSubmit={enter}>
                <fieldset className="!flex flex-wrap items-end gap-3 !border-0 !p-0 !shadow-none" disabled={blocked || preview.isFetching}>
                  <div className="min-w-[180px] flex-1"><CountField /></div>
                  <label className="min-w-[220px] flex-[1.5]">Giải trình chênh lệch<input name="note" maxLength={1000} /></label>
                  <button className="primary !w-auto shrink-0">Xác nhận chốt ca</button>
                </fieldset>
              </form>
            </>}
            <button disabled={busy} onClick={() => { check(""); warn(""); }}>Quay lại ca</button>
          </>}
        </>}
      </>}
    <div className="mt-6 border-t border-slate-200 pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="!m-0">Biên bản của tôi tại quầy</h3>
        {history.data && history.data.length > 0 && (
          <span className="text-xs font-medium text-slate-500">
            {history.data.length} biên bản
          </span>
        )}
      </div>
      {history.isError ? (!state.isError && <ReadError error={history.error} retry={() => void history.refetch()} />) :
        !history.data ? <p>Đang tải biên bản…</p> : !history.data.length ? <p className="text-sm text-slate-500">Chưa có biên bản.</p> : (() => {
          // Ưu tiên biên bản chưa khóa (chờ duyệt / chờ khóa) lên trên, tối đa 3 biên bản gần nhất hiển thị mặc định
          const ordered = [
            ...history.data.filter(item => item.status !== "LOCKED"),
            ...history.data.filter(item => item.status === "LOCKED"),
          ];
          const recentLimit = 3;
          const recent = ordered.slice(0, recentLimit);
          const older = ordered.slice(recentLimit);
          const pageSize = 10;
          const pageCount = Math.max(1, Math.ceil(older.length / pageSize));
          const currentPage = Math.min(olderPage, pageCount - 1);
          const pagedOlder = older.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

          return (
            <div className="space-y-2.5">
              {recent.map(item => (
                <ShiftReport key={item.statement.shiftId} data={item.statement} status={item.status} />
              ))}
              {older.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    aria-expanded={showOlderReports}
                    onClick={() => setShowOlderReports(prev => !prev)}
                  >
                    {showOlderReports
                      ? `Ẩn lịch sử biên bản cũ (${older.length})`
                      : `Xem lịch sử biên bản cũ (${older.length})`}
                  </button>
                  {showOlderReports && (
                    <div className="mt-3 space-y-2.5">
                      {pagedOlder.map(item => (
                        <ShiftReport key={item.statement.shiftId} data={item.statement} status={item.status} />
                      ))}
                      {pageCount > 1 && (
                        <Pagination
                          label="Phân trang lịch sử biên bản cũ"
                          summary={`Trang ${currentPage + 1} / ${pageCount}`}
                          page={currentPage}
                          last={currentPage + 1 === pageCount}
                          totalPages={pageCount}
                          busy={false}
                          change={setOlderPage}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
    </div>
  </section>;
}
