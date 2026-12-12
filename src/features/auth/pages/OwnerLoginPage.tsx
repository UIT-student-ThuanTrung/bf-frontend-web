import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { loginOwner, type OwnerLoginRequest } from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { defaultRouteForRole } from "@/shared/auth/roles";
import { isSessionActive, startSession } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";

function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Không thể đăng nhập. Vui lòng thử lại.";
}

export function OwnerLoginPage() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const mutation = useMutation({
    mutationFn: (credentials: OwnerLoginRequest) => loginOwner(credentials),
    onSuccess: (data) => {
      const active = startSession(
        data.accessToken,
        Date.now(),
        {
          fullName: data.user?.fullName,
          email: data.user?.email ?? email.trim(),
          status: data.user?.status,
          tenantCode: data.currentTenant?.tenantCode,
          tenantName: data.currentTenant?.tenantName,
          availableTenants: data.availableTenants,
        },
        {
          refreshToken: data.refreshToken,
          refreshExpiresAt: data.refreshExpiresAt,
        },
      );
      navigate(from ?? defaultRouteForRole(active.claims.role), { replace: true });
    },
    onError: () => setPassword(""),
  });

  if (isSessionActive(session)) {
    return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({ email: email.trim(), password });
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

            {mutation.isError && (
              <p role="alert" className="text-sm text-rose-600">
                {messageOf(mutation.error)}
              </p>
            )}

            <button
              type="submit"
              disabled={mutation.isPending}
              className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors"
            >
              {mutation.isPending ? "Đang đăng nhập…" : "Đăng nhập"}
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
