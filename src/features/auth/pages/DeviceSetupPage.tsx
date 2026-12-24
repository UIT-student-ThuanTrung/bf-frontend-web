import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiError } from "@/shared/api/client";
import { clearDeviceConfig } from "@/shared/device/device-config";
import { endSession, getSessionEpoch, getSessionSnapshot, setBootstrapBlocked, getSessionNotice } from "@/shared/auth/session";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { getDeviceConfig, saveDeviceConfig } from "@/shared/device/device-config";
import { isSessionActive } from "@/shared/auth/session";
import { defaultRouteForRole, deviceLoginPath, isDeviceArea } from "@/shared/auth/roles";
import { useSession } from "@/shared/auth/useSession";
import { AuthPanel, Feedback } from "@/shared/ui/AuthPanel";
import { useAction } from "@/shared/lib/use-action";
import { AlertTriangle, ArrowLeftRight } from "lucide-react";
import { resolveTenant, type TenantInfoResponse } from "@/features/auth/api/auth-api";
export function DeviceSetupPage() {
  const navigate = useNavigate(); const session = useSession(); const action = useAction(); const [code, setCode] = useState(() => getDeviceConfig()?.tenantCode ?? ""); const [info, setInfo] = useState<TenantInfoResponse | null>(null);
  const [params] = useSearchParams();
  const target = params.get("area");
  const loginPath = deviceLoginPath(isDeviceArea(target) ? target : undefined);
  const device = getDeviceConfig();
  if (isSessionActive(session) && session.claims.profile === "tenant" && session.claims.role !== "OWNER" &&
      device && device.tenantId === session.claims.tenantId && session.claims.branchId) {
    return <SwitchDevice key={getSessionEpoch()} name={device.tenantName} back={defaultRouteForRole(session.claims.role)}
      reset={() => { setCode(""); setInfo(null); }} />;
  }
  if (isSessionActive(session)) return <AuthPanel notice={getSessionNotice()} title="Thiết bị đang có phiên làm việc" device><p>Hãy quay lại phiên làm việc và đăng xuất trước khi đổi gian hàng trên thiết bị này.</p><Link to={defaultRouteForRole(session.claims.role)}>Quay lại phiên làm việc</Link></AuthPanel>;
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void action.run(async signal => { const normalized = code.trim().toLowerCase(); if (!/^[a-z0-9-]{4,30}$/.test(normalized)) { action.setMessage("Mã gian hàng gồm chữ thường, số, dấu gạch ngang và dài 4–30 ký tự."); return; } setInfo(await resolveTenant(normalized, signal)); }); }
  return <AuthPanel notice={getSessionNotice()} title="Thiết lập thiết bị" device><Feedback message={action.message} />{info ? <><h2>{info.tenantName}</h2><p>Mã gian hàng: {info.tenantCode}</p><p>Xác nhận đây là gian hàng của thiết bị này.</p><div className="cp4-actions"><button className="primary" onClick={() => { saveDeviceConfig(info); navigate(loginPath, { replace: true }); }}>Xác nhận gian hàng</button><button onClick={() => setInfo(null)}>Nhập lại</button></div></> : <form onSubmit={submit}><label>Mã gian hàng<input required autoComplete="off" autoCapitalize="none" value={code} disabled={action.busy} onChange={e => setCode(e.target.value)} /></label><button className="primary" disabled={action.busy}>{action.busy ? "Đang kiểm tra…" : "Tiếp tục"}</button></form>}</AuthPanel>;
}

const switchPath = "/api/v1/auth/device-switch";

function SwitchDevice({ name, back, reset }: { name: string; back: string; reset: () => void }) {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [approver, setApprover] = useState("");
  const action = useAction();
  const client = useQueryClient();
  const epoch = getSessionEpoch();
  const session = getSessionSnapshot();
  const people = useQuery({
    queryKey: ["device-switch", epoch, session?.claims.tenantId, session?.claims.branchId],
    enabled: open, gcTime: 0, retry: false,
    queryFn: ({ signal }) => apiClient<{ approverId: string; displayName: string }[]>(
      switchPath + "/approvers", { signal, cache: "no-store" }),
  });
  function approve(event: FormEvent) {
    event.preventDefault();
    if (!session || !people.data?.some(p => p.approverId === approver) || !/^[0-9]{4}$/.test(pin)) return;
    setPin("");
    void action.run(async signal => {
      try {
        const approved = await apiClient<boolean>(switchPath, {
          method: "POST", noRefresh: true, signal, body: { approverId: approver, pin },
        });
        if (signal.aborted || epoch !== getSessionEpoch() || session !== getSessionSnapshot()) return;
        if (approved !== true) throw new Error();
        setBootstrapBlocked(true);
        reset();
        endSession();
        void client.cancelQueries();
        client.clear();
        if (getDeviceConfig()?.tenantId === session.claims.tenantId) clearDeviceConfig();
      } catch (error) {
        action.setMessage(error instanceof ApiError && error.status === 403 ? "Chưa được duyệt. Kiểm tra người duyệt và PIN." :
          error instanceof ApiError && error.status === 429 ? "Đã tạm khóa xác thực. Vui lòng thử lại sau." :
          "Chưa xác nhận được việc đổi gian hàng. Kiểm tra lại phiên trước khi tiếp tục.");
      }
    });
  }
  return <AuthPanel title="Đổi gian hàng" device>
    <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
        <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <span className="block text-xs font-medium text-slate-500">Thiết bị đang kết nối</span>
        <strong className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {name}
        </strong>
      </div>
    </div>
    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-sm text-amber-900">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
      <p className="m-0 !text-sm leading-relaxed">
        Thiết bị đang dùng {name}. Sau khi được duyệt, bạn sẽ đăng xuất và xóa mã gian hàng trên thiết bị. Hãy đăng nhập lại ở gian hàng mới.
      </p>
    </div>
    {!open ? (
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {!action.busy && (
          <Link
            to={back}
            className="flex-1 rounded-lg border border-slate-300 bg-white !text-sm !font-semibold !text-slate-700 hover:!bg-slate-50"
          >
            Quay lại phiên làm việc
          </Link>
        )}
        <button className="primary flex-1 !text-sm" onClick={() => setOpen(true)}>
          Yêu cầu phê duyệt
        </button>
      </div>
    ) : people.isError ? (
      <button className="w-full" onClick={() => void people.refetch()}>Không tải được người duyệt. Thử lại</button>
    ) : !people.data ? (
      <p role="status" className="text-sm text-slate-500">Đang tải người duyệt…</p>
    ) : !people.data.length ? (
      <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
        Chưa có người duyệt. Chủ quán hoặc quản lý chi nhánh cần đăng ký PIN phê duyệt trong hồ sơ.
      </p>
    ) : (
      <form onSubmit={approve} className="space-y-3">
        <Feedback message={action.message} />
        <label>Người duyệt<select required disabled={action.busy} value={approver}
          onChange={e => { setApprover(e.target.value); setPin(""); }}>
          <option value="">Chọn chủ quán hoặc quản lý</option>
          {people.data.map(person => <option key={person.approverId} value={person.approverId}>{person.displayName}</option>)}
        </select></label>
        <label>PIN phê duyệt<input type="password" inputMode="numeric" required pattern="[0-9]{4}"
          maxLength={4} autoComplete="off" disabled={action.busy} value={pin} onChange={e => setPin(e.target.value)} /></label>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {!action.busy && (
            <Link
              to={back}
              className="flex-1 rounded-lg border border-slate-300 bg-white !text-sm !font-semibold !text-slate-700 hover:!bg-slate-50"
            >
              Quay lại phiên làm việc
            </Link>
          )}
          <button className="primary flex-1 !text-sm" disabled={action.busy}>Duyệt và đăng xuất</button>
        </div>
      </form>
    )}
    {open && !people.data?.length && !action.busy && (
      <Link
        to={back}
        className="w-full rounded-lg border border-slate-300 bg-white !text-sm !font-semibold !text-slate-700 hover:!bg-slate-50"
      >
        Quay lại phiên làm việc
      </Link>
    )}
  </AuthPanel>;
}
