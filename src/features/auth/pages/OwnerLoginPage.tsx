import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { loginOwner, switchTenant, type TenantSummaryResponse } from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { decodeJwtClaims } from "@/shared/auth/jwt";
import { useAction } from "@/shared/lib/use-action";
import { useLogout } from "@/shared/auth/useLogout";
import { defaultRouteForRole } from "@/shared/auth/roles";
import { getSessionNotice, isSessionActive, startSession } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";

export function OwnerLoginPage() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const action = useAction();
  const { logout, pending: loggingOut } = useLogout("/login");
  const [choices, setChoices] = useState<TenantSummaryResponse[]>([]);
  const [selected, setSelected] = useState("");
  const returnPath = from?.startsWith("/") && !from.startsWith("//") ? from : defaultRouteForRole("OWNER");

  if (isSessionActive(session) && choices.length === 0) {
    return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void action.run(async signal => {
      try {
        const data = await loginOwner({ email: email.trim(), password }, signal);
        const claims = decodeJwtClaims(data.accessToken);
        if (data.availableTenants.length === 0) throw new ApiError("Không có gian hàng khả dụng. Vui lòng liên hệ hỗ trợ.", 403);
        if (claims.role !== "OWNER" || claims.tenantId !== data.currentTenant.id
            || !data.availableTenants.some(tenant => tenant.id === data.currentTenant.id)) {
          throw new Error("Ngữ cảnh đăng nhập không hợp lệ.");
        }
        if (data.availableTenants.length > 1) {
          setChoices(data.availableTenants);
          setSelected(data.currentTenant.id);
        }
        startSession(data.accessToken, Date.now(), {
          fullName: data.user?.fullName,
          email: data.user?.email ?? email.trim(),
          status: data.user?.status,
          tenantCode: data.currentTenant.tenantCode,
          tenantName: data.currentTenant.tenantName,
          availableTenants: data.availableTenants,
        }, data);
        if (data.availableTenants.length === 1) navigate(returnPath, { replace: true });
      } finally {
        setPassword("");
      }
    });
  }

  function chooseTenant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void action.run(async signal => {
      if (!session || !choices.some(tenant => tenant.id === selected)) throw new Error("Gian hàng không hợp lệ.");
      if (selected !== session.claims.tenantId) {
        const result = await switchTenant(selected, signal);
        const claims = decodeJwtClaims(result.accessToken);
        if (claims.role !== "OWNER" || claims.subject !== session.claims.subject
            || claims.tenantId !== selected || result.currentTenant.id !== selected) {
          throw new Error("Ngữ cảnh chuyển gian hàng không hợp lệ.");
        }
        startSession(result.accessToken, Date.now(), {
          ...session.profile, tenantCode: result.currentTenant.tenantCode, tenantName: result.currentTenant.tenantName,
        }, undefined, true);
      }
      navigate(returnPath, { replace: true });
    });
  }

  if (isSessionActive(session) && choices.length > 1) {
    return <main className="min-h-screen bg-slate-100 grid place-items-center p-4">
      <form onSubmit={chooseTenant} className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-bold">Chọn gian hàng</h1>
        <label className="block">Gian hàng làm việc
          <select className="mt-1 block w-full rounded border p-2" value={selected}
            onChange={event => setSelected(event.target.value)} disabled={action.busy || loggingOut}>
            {choices.map(tenant => <option key={tenant.id} value={tenant.id}>{tenant.tenantName}</option>)}
          </select>
        </label>
        {action.message && <p role="alert" className="text-red-700">{action.message}</p>}
        <div className="flex gap-3">
          <button disabled={action.busy || loggingOut} className="rounded bg-blue-600 px-4 py-2 text-white">Tiếp tục</button>
          <button type="button" disabled={action.busy || loggingOut} onClick={() => void logout()}>Đăng xuất</button>
        </div>
      </form>
    </main>;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại trang chủ
        </Link>
        <div className="h-12 w-12 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold text-xl mx-auto shadow-sm">
          BF
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold tracking-tight text-slate-900">Đăng nhập Web Admin</h2>
        <p className="mt-1 text-center text-sm text-slate-600">Dành cho chủ cửa hàng và quản lý</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-200 sm:rounded-xl sm:px-10">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {getSessionNotice() && <p role="status" className="text-sm text-slate-600">{getSessionNotice()}</p>}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="owner@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Mật khẩu
              </label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="h-4 w-4" />
                </div>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-10 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
              className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors"
            >
              {action.busy ? "Đang đăng nhập…" : "Đăng nhập"}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between text-xs">
            <Link to="/forgot-password" className="font-medium text-indigo-600 hover:underline">
              Quên mật khẩu?
            </Link>
            <Link to="/register" className="font-medium text-indigo-600 hover:underline">
              Đăng ký gian hàng mới
            </Link>
          </div>

          <div className="mt-4 border-t border-slate-200 pt-4 text-xs text-slate-500 text-center">
            Phiên đăng nhập chỉ lưu trong bộ nhớ trình duyệt. Tải lại trang sẽ yêu cầu đăng nhập lại.
          </div>
        </div>
      </div>
    </div>
  );
}
