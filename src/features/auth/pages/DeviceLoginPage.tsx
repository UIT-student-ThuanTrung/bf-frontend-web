import { LogoutConfirmation } from "@/shared/auth/StaffAccount";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, ArrowRight, ChefHat, Eye, EyeOff, Store, Tablet, Warehouse } from "lucide-react";
import { loginStaff } from "@/features/auth/api/auth-api";
import { decodeJwtClaims } from "@/shared/auth/jwt";
import { useAction } from "@/shared/lib/use-action";
import { canAccessArea, defaultRouteForRole, deviceAreaLabel, deviceLanding, deviceLoginPath, isDeviceArea, ROLE_LABELS } from "@/shared/auth/roles";
import { getSessionNotice, isSessionActive, startStaffSession } from "@/shared/auth/session";
import { useSession, useSessionBootstrapping } from "@/shared/auth/useSession";
import { useLogout } from "@/shared/auth/useLogout";
import { getDeviceConfig } from "@/shared/device/device-config";

const WORKSPACES = [
  { id: "pos", Icon: Tablet, detail: "Thu ngân và phục vụ" },
  { id: "kds", Icon: ChefHat, detail: "Nhân viên bếp và bar" },
  { id: "warehouse", Icon: Warehouse, detail: "Nhân viên thủ kho" },
] as const;

export function DeviceLoginPage() {
  const session = useSession();
  const bootstrapping = useSessionBootstrapping();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const target = params.get("area");
  const area = isDeviceArea(target) ? target : undefined;
  const areaLabel = area ? deviceAreaLabel(area) : undefined;
  const setupPath = area ? `/device/setup?area=${area}` : "/device/setup";
  const [confirmExit, setConfirmExit] = useState(false);
  const { logout, pending: switching } = useLogout(deviceLoginPath(area));
  const device = getDeviceConfig();

  const [username, setUsername] = useState("");
  const [changePin, setChangePin] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);

  const action = useAction();

  if (bootstrapping && !session) return <p className="p-6" role="status">Đang kiểm tra phiên đăng nhập…</p>;
  if (isSessionActive(session)) {
    const role = session.claims.role;
    if (!area || canAccessArea(role, area)) return <Navigate to={deviceLanding(area, role)} replace />;
    return <main className="grid min-h-screen place-items-center bg-slate-100 p-4">
      <section className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Mở {areaLabel}</h1>
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Bạn đang dùng phiên {ROLE_LABELS[role]}. Hãy đổi nhân viên để vào {areaLabel}.
        </p>
        <button type="button" disabled={switching} onClick={() => setConfirmExit(true)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {switching ? "Đang đóng phiên…" : "Đổi nhân viên"}
        </button>
        {confirmExit && <LogoutConfirmation logout={logout} loggingOut={switching} close={() => setConfirmExit(false)} />}
        <Link className="block text-sm text-blue-700 hover:underline" to={defaultRouteForRole(role)}>Quay lại phiên đang dùng</Link>
      </section>
    </main>;
  }
  if (!device) return <Navigate to={setupPath} replace />;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!device) return;
    void action.run(async signal => {
      try {
        const data = await loginStaff(device.tenantId, { username: username.trim(), pin, ...(changePin ? { newPin } : {}) }, signal);
        const claims = decodeJwtClaims(data.accessToken);
        if (claims.tenantId !== device.tenantId || data.tenantId !== device.tenantId
            || claims.subject !== data.userId || claims.role !== data.roleCode || data.status !== "ACTIVE"
            || (data.branchId && claims.branchId !== data.branchId)) {
          throw new Error("Ngữ cảnh nhân viên không hợp lệ.");
        }
        startStaffSession(data.accessToken, data.refreshToken, data.refreshExpiresAt, {
          fullName: data.fullName, username: data.username, status: data.status,
          tenantName: device.tenantName, tenantCode: device.tenantCode,
        });
        if (!area || canAccessArea(claims.role, area)) navigate(deviceLanding(area, claims.role), { replace: true });
      } finally {
        setPin(""); setNewPin("");
      }
    });
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--color-bg-canvas,#f5f7fa)] px-4 py-6 sm:py-12">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
        <aside className="bg-slate-950 p-4 text-white sm:p-6 lg:p-8">
          <div className="flex items-center gap-3">
            <Store aria-hidden="true" className="h-10 w-10 shrink-0 rounded-xl bg-blue-600 p-2.5" />
            <div className="min-w-0"><strong className="block">{device.tenantName}</strong><span className="text-xs text-slate-300">BF F&amp;B</span></div>
          </div>
          <nav aria-label="Khu vực làm việc" className="mt-4 grid grid-cols-3 gap-1.5 md:mt-8 md:grid-cols-1 md:gap-2">
            {WORKSPACES.map(({ id, Icon, detail }) => (
              <Link key={id} to={deviceLoginPath(id)} aria-current={id === area ? "page" : undefined}
                className={`flex min-w-0 items-center gap-2 rounded-xl border px-2 py-2.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-blue-300 md:gap-3 md:px-3 ${id === area ? "border-blue-400 bg-blue-600 text-white" : "border-slate-700 bg-white/5 hover:bg-white/15"}`}>
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="min-w-0 md:flex-1">{deviceAreaLabel(id)}<span className="hidden text-xs font-normal text-slate-100 md:block">{detail}</span></span>
                <ArrowRight aria-hidden="true" className="hidden h-4 w-4 md:block" />
              </Link>
            ))}
          </nav>
        </aside>
        <section className="p-5 sm:p-8 lg:p-10">
          <Link to="/" className="mb-3 inline-flex min-h-10 items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-blue-800">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Về trang chủ
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{areaLabel ? `Đăng nhập ${areaLabel}` : "Đăng nhập nhân viên"}</h1>
          <p className="mt-2 text-sm text-slate-600">{areaLabel ? `Đăng nhập vào ${areaLabel} bằng tên đăng nhập và mã PIN.` : "Đăng nhập ca làm việc bằng tài khoản và mã PIN của bạn."}</p>

          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            {getSessionNotice() && <p role="status" className="text-sm text-slate-600">{getSessionNotice()}</p>}
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-slate-700">
                Tên đăng nhập
              </label>
              <input
                id="username"
                name="username"
                required
                autoComplete="off"
                autoCapitalize="none"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1 block min-h-12 w-full rounded-lg border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label htmlFor="pin" className="block text-sm font-medium text-slate-700">
                Mã PIN
              </label>
              <div className="relative mt-1">
                <input
                  id="pin"
                  name="pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="[0-9]{4,6}"
                  maxLength={6}
                  required
                  autoComplete="off"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  className="block min-h-12 w-full rounded-lg border border-slate-300 pl-3 pr-12 text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? "Ẩn mã PIN" : "Hiện mã PIN"}
                  className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-lg text-slate-500 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2"><input type="checkbox" checked={changePin}
              onChange={e => { setChangePin(e.target.checked); setNewPin(""); }} /> Đổi PIN hoặc đăng nhập bằng PIN tạm</label>
            {changePin && <label className="block">PIN mới (quản lý 6 số, nhân viên 4 số)
              <input type="password" required inputMode="numeric" autoComplete="new-password"
                maxLength={6} pattern="[0-9]{4}|[0-9]{6}" value={newPin} onChange={e => setNewPin(e.target.value)}
                className="mt-1 block min-h-12 w-full rounded-lg border px-3" />
              <span className="text-sm">Nhập PIN cũ hoặc PIN tạm ở ô trên. Sau khi đổi, các phiên cũ sẽ kết thúc.</span>
            </label>}
            {action.message && (
              <p role="alert" className="text-sm text-rose-600">
                {action.message}
              </p>
            )}

            <button
              type="submit"
              disabled={action.busy}
              className="min-h-12 w-full rounded-lg bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {action.busy ? "Đang đăng nhập…" : "Đăng nhập ca"}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4 text-center">
            <Link to={setupPath} className="text-xs font-medium text-slate-500 hover:text-slate-800">
              Đổi gian hàng trên thiết bị này
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
