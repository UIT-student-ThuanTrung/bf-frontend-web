import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { loginStaff } from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { defaultRouteForRole } from "@/shared/auth/roles";
import { isSessionActive, startSession } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { getDeviceConfig } from "@/shared/device/device-config";

interface StaffCredentials {
  tenantId: string;
  username: string;
  pin: string;
}

export function DeviceLoginPage() {
  const session = useSession();
  const navigate = useNavigate();
  const device = getDeviceConfig();

  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);

  const mutation = useMutation({
    mutationFn: (credentials: StaffCredentials) =>
      loginStaff(credentials.tenantId, { username: credentials.username, pin: credentials.pin }),
    onSuccess: (data) => {
      const active = startSession(
        data.accessToken,
        Date.now(),
        {
          fullName: data.fullName,
          username: data.username,
          status: data.status,
          tenantName: device?.tenantName,
          tenantCode: device?.tenantCode,
        },
        {
          refreshToken: data.refreshToken,
          refreshExpiresAt: data.refreshExpiresAt,
        },
      );
      navigate(defaultRouteForRole(active.claims.role), { replace: true });
    },
    // PIN không được giữ lại sau khi gửi (xem .agent/rules/40-security).
    onSettled: () => setPin(""),
  });

  if (!device) {
    return <Navigate to="/device/setup" replace />;
  }
  if (isSessionActive(session)) {
    return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!device) return;
    mutation.mutate({ tenantId: device.tenantId, username: username.trim(), pin });
  }

  const message = mutation.error instanceof ApiError ? mutation.error.message : "Không thể đăng nhập. Vui lòng thử lại.";

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 px-4">
      <div className="mx-auto w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Gian hàng</p>
        <h1 className="text-xl font-bold text-slate-900">{device.tenantName}</h1>
        <p className="mt-1 text-sm text-slate-600">Đăng nhập ca làm việc bằng tài khoản và mã PIN của bạn.</p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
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

          {mutation.isError && (
            <p role="alert" className="text-sm text-rose-600">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={mutation.isPending}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
          >
            {mutation.isPending ? "Đang đăng nhập…" : "Đăng nhập ca"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-4 text-center">
          <Link to="/device/setup" className="text-xs font-medium text-slate-500 hover:text-slate-800">
            Đổi gian hàng trên thiết bị này
          </Link>
        </div>
      </div>
    </div>
  );
}
