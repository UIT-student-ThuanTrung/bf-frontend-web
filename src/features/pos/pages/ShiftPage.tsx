import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { MonitorOff } from "lucide-react";
import { Link } from "react-router";
import { canUseRegister, change, currentPolicy, listRegisters, registers, type Action, type Device, type Revision } from "@/features/pos/api/register";
import { useSession } from "@/shared/auth/useSession";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { canAccessArea } from "@/shared/auth/roles";
import { getSessionEpoch, getSessionSignal } from "@/shared/auth/session";
import { ApiError, errorMessage } from "@/shared/api/client";
import { CurrencyInput } from "@/shared/ui/CurrencyInput";
import { Dialog } from "@/shared/ui/Dialog";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { RequiredMark } from "@/shared/ui/RequiredMark";
import { BranchShifts } from "./ShiftReports";
import { CounterWorkspace } from "./CounterWorkspace";
import "@/features/pos/pages/shift.css";

export function ShiftPage({ inAdmin = false }: { inAdmin?: boolean }) {
  const user = useSession()?.claims;
  if (!user || !canUseRegister(user.role)) return <p role="alert">Không có quyền sử dụng quầy.</p>;
  if (!user.branchId && inAdmin) return <section><h1 className="mb-2 text-2xl font-bold">Ca làm việc</h1><p role="status">Chọn chi nhánh trên thanh điều hướng để xem ca làm việc.</p></section>;
  if (!user.branchId) return <p role="alert">Cần chọn chi nhánh trước. <Link to="/admin/cashflow">Chọn chi nhánh</Link></p>;
  return <Registers key={getSessionEpoch()} branch={user.branchId} manager={canAccessArea(user.role, "admin")} inAdmin={inAdmin} />;
}

function Registers({ branch, manager, inAdmin }: { branch: string; manager: boolean; inAdmin: boolean }) {
  const { branch: activeBranch } = useActiveBranch();
  const [online, setOnline] = useState(navigator.onLine);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<Action>();
  const [revoking, setRevoking] = useState<Device>();
  const [label, setLabel] = useState("");
  const lock = useRef(false);
  const context = ["counter", getSessionEpoch(), branch];
  const devices = useQuery({
    queryKey: [...context, manager ? "management" : "cashier"],
    queryFn: async ({ signal }) => manager ? { all: await listRegisters(signal), current: null } : registers(signal),
    retry: false, refetchOnWindowFocus: "always",
  });
  const policy = useQuery({ queryKey: [...context, "policy"], enabled: manager, queryFn: ({ signal }) => currentPolicy(signal), retry: false });
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  const current = devices.data?.current;
  const activeDevices = devices.data?.all.filter(d => d.status === "ACTIVE") ?? [];
  const revokedDevices = devices.data?.all.filter(d => d.status === "REVOKED") ?? [];
  const blocked = busy || !!retry || !online || devices.isFetching || !devices.data || devices.isError;
  async function send(action: Action) {
    if (lock.current || !navigator.onLine) return;
    const signal = getSessionSignal();
    lock.current = true; setBusy(true); setNotice(""); setProblem("");
    try {
      await change(action, signal);
      if (signal.aborted) return;
      setRetry(undefined); setRevoking(undefined);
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
    {problem && <MessageBox tone="error">{problem}</MessageBox>}
    {retry && <button disabled={!online || busy} onClick={() => void send(retry)}>Gửi lại đúng yêu cầu</button>}
  </>;
  return <div className={inAdmin ? "cp4-screen shift-workspace is-admin" : "cp4-screen shift-workspace"}>
    <div className="shift-header">
      <div>
        <h1>Ca làm việc</h1>
        {activeBranch && <p className="shift-branch-name">Chi nhánh {activeBranch.branchName}</p>}
      </div>
      <div className="shift-nav-links">
        {manager && <Link to="/admin/cashflow">Về sổ quỹ</Link>}
        {inAdmin && <Link to="/admin/tables">Sơ đồ bàn</Link>}
      </div>
    </div>
    {!online && <p role="alert" className="cp4-error shift-feedback">Mất kết nối. Không tự gửi lại thao tác.</p>}
    {notice && <MessageBox tone="success">{notice}</MessageBox>}
    {!revoking && (problem || retry) && <div className="shift-feedback">{feedback}</div>}
    {devices.isError ? <ReadError error={devices.error} busy={devices.isFetching} retry={() => void devices.refetch()} /> : !devices.data ? <p role="status">Đang xác minh quầy…</p> :
      <section className="cp4-panel">
        <div className="shift-panel-head">
          <div>
            <h3>{manager ? "Quầy hoạt động tại chi nhánh" : current ? "Quầy của phiên · " + current.label : "Chọn quầy cho phiên này"}</h3>
            {current && <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13 }}>Đăng nhập lại để sử dụng quầy khác.</p>}
          </div>
          {current && <span className="shift-pill is-info">Đã gắn quầy</span>}
        </div>
        {!activeDevices.length ? (
          <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
            <MonitorOff aria-hidden="true" className="mb-1 h-10 w-10 rounded-xl bg-blue-100 p-2.5 text-blue-800" />
            <p className="max-w-sm text-sm text-slate-700">
              {manager ? "Chưa có quầy hoạt động. Đăng ký quầy bên dưới để thu ngân mở ca." : "Chưa có quầy hoạt động. Nhờ quản lý đăng ký quầy để mở ca."}
            </p>
          </div>
        ) : !current && !manager && <p className="text-sm text-slate-600">Chọn một quầy bên dưới để mở ca.</p>}
        <div className="shift-register-grid">
          {activeDevices.map(d => <div className={current?.deviceId === d.deviceId ? "shift-register-card is-current" : "shift-register-card"} key={d.deviceId}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <strong>{d.label}</strong>
              <span className="shift-pill is-open">Hoạt động</span>
            </div>
            <div className="cp4-actions" style={{ margin: 0 }}>
              {!manager && !current && <button className="primary" disabled={blocked} onClick={() => void send({ kind: "bind", id: d.deviceId })}>Gắn quầy {d.label}</button>}
              {manager && <button disabled={blocked} onClick={() => { setProblem(""); setRevoking(d); }}>Thu hồi {d.label}</button>}
            </div>
          </div>)}
        </div>
        {manager && revokedDevices.length > 0 && <RevokedRegisters devices={revokedDevices} />}
        {manager && <form className="!flex flex-wrap items-end gap-3 mt-3 pt-3 border-t border-slate-100" onSubmit={e => {
          e.preventDefault();
          if (label.trim() && !blocked) void send({ kind: "register", body: { operationId: crypto.randomUUID(), label: label.trim() } });
        }}>
          <label className="min-w-[240px] flex-1 max-w-md"><span>Tên quầy<RequiredMark /></span><input required maxLength={80} placeholder="VD: Quầy thu ngân 01" value={label} disabled={blocked} onChange={e => setLabel(e.target.value)} /></label>
          <button className="primary !w-auto shrink-0" disabled={blocked || !label.trim()}>Đăng ký quầy</button>
        </form>}
      </section>}
    {current && !manager && !devices.isError && <CounterWorkspace key={current.deviceId} device={current.deviceId} disabled={blocked} />}
    {manager ? (
      <div className="grid items-start gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <BranchShifts disabled={busy || !online} />
        </div>
        <div className="grid min-w-0 gap-5 lg:col-span-4">
          {policy.isError ? (
            <ReadError error={policy.error} retry={() => void policy.refetch()} />
          ) : policy.isPending ? (
            <p role="status">Đang tải cấu hình…</p>
          ) : (
            <Settings
              key={policy.data?.revision ?? "first"}
              value={policy.data}
              disabled={blocked || policy.isFetching}
              submit={send}
            />
          )}
        </div>
      </div>
    ) : null}
    {revoking && <Dialog title={"Thu hồi " + revoking.label} busy={busy || !!retry} onClose={() => setRevoking(undefined)}>
      <p>Ngừng sử dụng ngay cả khi còn đơn treo. Đơn vẫn thuộc két gốc.</p>
      {feedback}
      {!retry && <button disabled={blocked} onClick={() => void send({ kind: "revoke", id: revoking.deviceId })}>Xác nhận thu hồi</button>}
    </Dialog>}
  </div>;
}

function RevokedRegisters({ devices }: { devices: Device[] }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const pageSize = 10;
  const pageCount = Math.ceil(devices.length / pageSize);
  const currentPage = Math.min(page, pageCount - 1);
  return <div className="mt-4 border-t border-slate-200 pt-3">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? "Ẩn lịch sử thu hồi" : "Xem quầy đã thu hồi"} ({devices.length})
    </button>
    {open && <>
      <ul className="my-3 divide-y divide-slate-100">
        {devices.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(device =>
          <li key={device.deviceId} className="py-2">{device.label}</li>)}
      </ul>
      {pageCount > 1 && <nav className="cp4-actions" aria-label="Phân trang quầy đã thu hồi">
        <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Trang trước</button>
        <span>Trang {currentPage + 1} / {pageCount}</span>
        <button type="button" disabled={currentPage + 1 === pageCount} onClick={() => setPage(currentPage + 1)}>Trang sau</button>
      </nav>}
    </>}
  </div>;
}

function Settings({ value, disabled, submit }: { value: Revision | null; disabled: boolean; submit: (action: Action) => Promise<void> }) {
  const [threshold, setThreshold] = useState<string>(value?.threshold ?? "");
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const cleanThreshold = threshold.replace(/[^0-9]/g, "");
    if (!disabled && cleanThreshold) {
      void submit({
        kind: "policy",
        body: {
          operationId: crypto.randomUUID(),
          previousRevision: value?.revision,
          threshold: cleanThreshold,
          blind: data.get("blind") === "yes",
        },
      });
    }
  }
  return (
    <section className="cp4-panel space-y-3">
      <div>
        <h3 className="m-0 text-base font-bold text-slate-900">Cấu hình ca theo chi nhánh</h3>
        {!value && <p className="mt-1 text-xs font-medium text-amber-700">Chưa cấu hình. Cần thiết lập trước khi mở ca đầu tiên.</p>}
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Thay đổi chỉ áp dụng từ ca mới. Khi chốt mù, thu ngân đếm tiền trước khi xem số hệ thống.
        </p>
      </div>
      <form className="grid gap-3" onSubmit={save}>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          <span>Chốt mù<RequiredMark /></span>
          <select
            name="blind"
            required
            disabled={disabled}
            defaultValue={!value ? "" : value.blind ? "yes" : "no"}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Chọn chế độ</option>
            <option value="yes">Bật</option>
            <option value="no">Tắt</option>
          </select>
        </label>
        <div className="grid gap-1 text-xs font-semibold text-slate-700">
          <label htmlFor="shift-threshold">
            Ngưỡng chênh lệch (₫)<RequiredMark />
          </label>
          <CurrencyInput
            id="shift-threshold"
            name="threshold"
            required
            disabled={disabled}
            value={threshold}
            allowEmpty
            onTextChange={(digits) => setThreshold(digits)}
            onValueChange={() => undefined}
          />
        </div>
        <button className="primary w-full" disabled={disabled}>
          Lưu cấu hình
        </button>
      </form>
    </section>
  );
}
