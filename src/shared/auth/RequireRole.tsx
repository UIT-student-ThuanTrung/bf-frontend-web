import { useRef, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { isSessionActive } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { canAccessArea, defaultRouteForRole, warehouseLoginPath, type AppArea } from "@/shared/auth/roles";

const LOGIN_PATH: Record<AppArea, string> = {
  warehouse: "/device/login",
  platform: "/platform/login",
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
  const location = useLocation();
  const lastRole = useRef(session?.claims.role);
  if (session) lastRole.current = session.claims.role;

  if (!isSessionActive(session)) {
    return <Navigate to={area === "warehouse" ? warehouseLoginPath(lastRole.current) : LOGIN_PATH[area]} replace state={{ from: location.pathname }} />;
  }

  if (!canAccessArea(session.claims.role, area)) {
    return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  }

  return <>{children}</>;
}
