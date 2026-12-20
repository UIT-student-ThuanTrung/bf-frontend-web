import { useRef, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { isSessionActive } from "@/shared/auth/session";
import { useSession, useSessionBootstrapping } from "@/shared/auth/useSession";
import { canAccessArea, defaultRouteForRole, deviceLoginPath, warehouseLoginPath, type AppArea } from "@/shared/auth/roles";

const LOGIN_PATH: Record<AppArea, string> = {
  warehouse: "/device/login",
  platform: "/platform/login",
  admin: "/login",
  pos: "/device/login",
  kds: deviceLoginPath("kds"),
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
  const location = useLocation();
  const bootstrapping = useSessionBootstrapping();
  const lastRole = useRef(session?.claims.role);
  if (session) lastRole.current = session.claims.role;

  if (bootstrapping && !session) return <p role="status">Đang khôi phục phiên…</p>;

  if (!isSessionActive(session)) {
    return <Navigate to={area === "warehouse" ? warehouseLoginPath(lastRole.current) : LOGIN_PATH[area]} replace state={{ from: location.pathname }} />;
  }

  if (!canAccessArea(session.claims.role, area)) {
    if (area === "kds" && session.claims.profile === "tenant") return <Navigate to={deviceLoginPath("kds")} replace />;
    return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  }

  return <>{children}</>;
}
