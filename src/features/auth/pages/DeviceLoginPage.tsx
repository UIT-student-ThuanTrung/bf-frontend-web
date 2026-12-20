import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import { loginStaff } from "@/features/auth/api/auth-api";
import { decodeJwtClaims } from "@/shared/auth/jwt";
import { useAction } from "@/shared/lib/use-action";
import { canAccessArea, defaultRouteForRole, deviceAreaLabel, deviceLanding, deviceLoginPath, isDeviceArea, ROLE_LABELS } from "@/shared/auth/roles";
import { getSessionNotice, isSessionActive, startStaffSession } from "@/shared/auth/session";
import { useSession, useSessionBootstrapping } from "@/shared/auth/useSession";
import { useLogout } from "@/shared/auth/useLogout";
import { getDeviceConfig } from "@/shared/device/device-config";

export function DeviceLoginPage() {
  const session = useSession();
  const bootstrapping = useSessionBootstrapping();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const target = params.get("area");
  const area = isDeviceArea(target) ? target : undefined;
  const areaLabel = area ? deviceAreaLabel(area) : undefined;
  const setupPath = area ? `/device/setup?area=${area}` : "/device/setup";
  const { logout, pending: switching } = useLogout(deviceLoginPath(area));
  const device = getDeviceConfig();

  const [username, setUsername] = useState("");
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
        <button type="button" disabled={switching} onClick={() => void logout()} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {switching ? "Đang đóng phiên…" : "Đổi nhân viên"}
        </button>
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
        const data = await loginStaff(device.tenantId, { username: username.trim(), pin }, signal);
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
        setPin("");
      }
    });
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 px-4">
      <div className="mx-auto w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Gian hàng</p>
        <h1 className="text-xl font-bold text-slate-900">{device.tenantName}</h1>
        <p className="mt-1 text-sm text-slate-600">{areaLabel ? `Đăng nhập vào ${areaLabel} bằng tên đăng nhập và mã PIN.` : "Đăng nhập ca làm việc bằng tài khoản và mã PIN của bạn."}</p>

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
              className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                className="block w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPin((prev) => !prev)}
                aria-label={showPin ? "Ẩn mã PIN" : "Hiện mã PIN"}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700"
              >
                {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {action.message && (
            <p role="alert" className="text-sm text-rose-600">
              {action.message}
            </p>
          )}

          <button
            type="submit"
            disabled={action.busy}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
          >
            {action.busy ? "Đang đăng nhập…" : "Đăng nhập ca"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-4 text-center">
          <nav aria-label="Khu vực làm việc" className="mb-3 flex flex-wrap justify-center gap-3 text-xs font-semibold text-blue-700">
            {(["pos", "kds", "warehouse"] as const).map((item) => (
              <Link key={item} to={deviceLoginPath(item)} aria-current={item === area ? "page" : undefined} className="hover:underline aria-[current=page]:underline">
                {deviceAreaLabel(item)}
              </Link>
            ))}
          </nav>
          <Link to={setupPath} className="text-xs font-medium text-slate-500 hover:text-slate-800">
            Đổi gian hàng trên thiết bị này
          </Link>
        </div>
      </div>
    </div>
  );
}
