import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { isSessionActive } from "@/shared/auth/session";
import { useSession, useSessionBootstrapping } from "@/shared/auth/useSession";
import { canAccessArea, defaultRouteForRole, type AppArea } from "@/shared/auth/roles";

const LOGIN_PATH: Record<AppArea, string> = {
  admin: "/login",
  pos: "/device/login",
  kds: "/device/login",
};

interface RequireRoleProps {
  area: AppArea;
  children: ReactNode;
}

/**
 * Chặn truy cập khu vực theo phiên hiện tại. Chỉ dùng để điều hướng giao diện.
 * Backend vẫn là nơi kiểm tra quyền thật cho mọi request dữ liệu.
 */
export function RequireRole({ area, children }: RequireRoleProps) {
  const session = useSession();
  const bootstrapping = useSessionBootstrapping();
  const location = useLocation();

  if (bootstrapping && !isSessionActive(session)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Đang khôi phục phiên đăng nhập…
      </div>
    );
  }

  if (!isSessionActive(session)) {
    return <Navigate to={LOGIN_PATH[area]} replace state={{ from: location.pathname }} />;
  }

  if (!canAccessArea(session.claims.role, area)) {
    return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  }

  return <>{children}</>;
}
