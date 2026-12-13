import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { canUseRegister, change, currentPolicy, registers, type Action, type Device, type Revision } from "@/features/pos/api/register";
import { useSession } from "@/shared/auth/useSession";
import { canAccessArea } from "@/shared/auth/roles";
import { endSession, getSessionEpoch, getSessionSignal } from "@/shared/auth/session";
import { ApiError, errorMessage } from "@/shared/api/client";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { BranchShifts } from "./ShiftReports";
import { CounterWorkspace } from "./CounterWorkspace";
import "@/features/pos/pages/shift.css";

export function ShiftPage() {
  const user = useSession()?.claims;
  if (!user || !canUseRegister(user.role)) return <p role="alert">Không có quyền sử dụng quầy.</p>;
  if (!user.branchId) return <p role="alert">Cần chọn chi nhánh trước. <Link to="/admin/cashflow">Chọn chi nhánh</Link></p>;
  return <Registers key={getSessionEpoch()} branch={user.branchId} manager={canAccessArea(user.role, "admin")} />;
}

function Registers({ branch, manager }: { branch: string; manager: boolean }) {
  const [online, setOnline] = useState(navigator.onLine);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<Action>();
  const [revoking, setRevoking] = useState<Device>();
  const [label, setLabel] = useState("");
  const lock = useRef(false);
  const context = ["counter", getSessionEpoch(), branch];
  const devices = useQuery({ queryKey: context, queryFn: ({ signal }) => registers(signal), retry: false, refetchOnWindowFocus: "always" });
  const policy = useQuery({ queryKey: [...context, "policy"], enabled: manager, queryFn: ({ signal }) => currentPolicy(signal), retry: false });
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  const current = devices.data?.current;
  const blocked = busy || !!retry || !online || devices.isFetching || !devices.data || devices.isError;
  async function send(action: Action) {
    if (lock.current || !navigator.onLine) return;
    const signal = getSessionSignal();
    lock.current = true; setBusy(true); setNotice(""); setProblem("");
    try {
      await change(action, signal);
      if (signal.aborted) return;
      setRetry(undefined); setRevoking(undefined);
      if (action.kind === "revoke" && current?.deviceId === action.id) { endSession(); return; }
      if (action.kind === "register") setLabel("");
      setNotice({ register: "Đã đăng ký quầy.", bind: "Đã gắn quầy vào phiên.", revoke: "Đã thu hồi quầy.", policy: "Đã lưu cấu hình cho ca mới." }[action.kind]);
      if (action.kind === "policy") await policy.refetch(); else await devices.refetch();
    } catch (error) {
      if (signal.aborted) return;
      const uncertain = !(error instanceof ApiError) || error.status >= 500 || error.status === 408;
      setRetry(uncertain ? action : undefined);
      setProblem(errorMessage(error));
      if (!uncertain && error instanceof ApiError && error.status === 409) {
        if (action.kind === "policy") await policy.refetch(); else await devices.refetch();
      }
    } finally { lock.current = false; setBusy(false); }
  }
  const feedback = <>
    {problem && <p role="alert" className="cp4-error">{problem}</p>}
    {retry && <button disabled={!online || busy} onClick={() => void send(retry)}>Gửi lại đúng yêu cầu</button>}
  </>;
  return <div className="cp4-screen shift-workspace">
    <h2>Ca làm việc</h2><p>Chi nhánh đã xác thực · {branch}</p>
    {!online && <p role="alert">Mất kết nối. Không tự gửi lại thao tác.</p>}
    {notice && <p role="status">{notice}</p>}
    {!revoking && feedback}
    {devices.isError ? <ReadError error={devices.error} busy={devices.isFetching} retry={() => void devices.refetch()} /> : !devices.data ? <p role="status">Đang xác minh quầy…</p> :
      <section className="cp4-panel">
        <h3>{current ? "Quầy của phiên · " + current.label : "Chọn quầy cho phiên này"}</h3>
        {current && <p>Đăng nhập lại để sử dụng quầy khác.</p>}
        {!devices.data.all.some(d => d.status === "ACTIVE") && <p>Chưa có quầy hoạt động.</p>}
        {devices.data.all.map(d => <div className="cp4-actions" key={d.deviceId}>
          <strong>{d.label}</strong>
          {d.status === "REVOKED" ? <span>Đã thu hồi</span> : <>
            {!current && <button className="primary" disabled={blocked} onClick={() => void send({ kind: "bind", id: d.deviceId })}>Gắn quầy {d.label}</button>}
            {manager && <button disabled={blocked} onClick={() => { setProblem(""); setRevoking(d); }}>Thu hồi {d.label}</button>}
          </>}
        </div>)}
        {manager && <form className="cp4-actions" onSubmit={e => {
          e.preventDefault();
          if (label.trim() && !blocked) void send({ kind: "register", body: { operationId: crypto.randomUUID(), label: label.trim() } });
        }}>
          <label>Tên quầy<input required maxLength={80} value={label} disabled={blocked} onChange={e => setLabel(e.target.value)} /></label>
          <button disabled={blocked || !label.trim()}>Đăng ký quầy</button>
        </form>}
      </section>}
    {current && !manager && !devices.isError && <CounterWorkspace key={current.deviceId} device={current.deviceId} disabled={blocked} />}
    {manager && <BranchShifts disabled={blocked} />}
    {manager && (policy.isError ? <ReadError error={policy.error} retry={() => void policy.refetch()} /> : policy.isPending ? <p role="status">Đang tải cấu hình…</p> :
      <Settings key={policy.data?.revision ?? "first"} value={policy.data} disabled={blocked || policy.isFetching} submit={send} />)}
    {manager && <Link to="/admin/cashflow">Về sổ quỹ</Link>}
    <Link to="/pos/tables">Sơ đồ bàn</Link>
    {revoking && <Dialog title={"Thu hồi " + revoking.label} busy={busy || !!retry} onClose={() => setRevoking(undefined)}>
      <p>Ngừng sử dụng ngay cả khi còn đơn treo. Đơn vẫn thuộc két gốc.</p>
      {feedback}
      {!retry && <button disabled={blocked} onClick={() => void send({ kind: "revoke", id: revoking.deviceId })}>Xác nhận thu hồi</button>}
    </Dialog>}
  </div>;
}

function Settings({ value, disabled, submit }: { value: Revision | null; disabled: boolean; submit: (action: Action) => Promise<void> }) {
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!disabled) void submit({ kind: "policy", body: { operationId: crypto.randomUUID(), previousRevision: value?.revision,
      threshold: String(data.get("threshold")), blind: data.get("blind") === "yes" } });
  }
  return <section className="cp4-panel">
    <h3>Cấu hình ca theo chi nhánh</h3>
    {!value && <p>Chưa cấu hình. Cần thiết lập trước khi mở ca đầu tiên.</p>}
    <p>Thay đổi chỉ áp dụng từ ca mới. Khi chốt mù, thu ngân đếm tiền trước khi xem số hệ thống.</p>
    <form className="cp4-actions" onSubmit={save}>
      <label>Chốt mù<select name="blind" required disabled={disabled} defaultValue={!value ? "" : value.blind ? "yes" : "no"}>
        <option value="">Chọn chế độ</option><option value="yes">Bật</option><option value="no">Tắt</option>
      </select></label>
      <label>Ngưỡng chênh lệch (₫)<input name="threshold" required inputMode="numeric" pattern="0|[1-9][0-9]*" disabled={disabled} defaultValue={value?.threshold} /></label>
      <button className="primary" disabled={disabled}>Lưu cấu hình</button>
    </form>
  </section>;
}
