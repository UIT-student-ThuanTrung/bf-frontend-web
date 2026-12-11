import { getSessionNotice } from "@/shared/auth/session";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { decodeJwtClaims } from "@/shared/auth/jwt";
import { isSessionActive, startStaffSession } from "@/shared/auth/session";
import { defaultRouteForRole } from "@/shared/auth/roles";
import { useSession } from "@/shared/auth/useSession";
import { getDeviceConfig } from "@/shared/device/device-config";
import { AuthPanel, Feedback } from "@/shared/ui/AuthPanel";
import { useAction } from "@/shared/lib/use-action";
import { loginStaff } from "@/features/auth/api/auth-api";
export function DeviceLoginPage() {
  const session = useSession(); const navigate = useNavigate(); const device = getDeviceConfig(); const action = useAction(); const [username, setUsername] = useState(""); const [pin, setPin] = useState("");
  if (!device) return <Navigate to="/device/setup" replace />;
  if (isSessionActive(session)) return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (!device) return; void action.run(async signal => {
    try { const data = await loginStaff(device.tenantId, { username: username.trim(), pin }, signal); const claims = decodeJwtClaims(data.accessToken); if (claims.tenantId !== device.tenantId || data.tenantId !== device.tenantId || claims.subject !== data.userId || claims.role !== data.roleCode) throw new Error("Ngữ cảnh nhân viên không hợp lệ."); startStaffSession(data.accessToken, data.refreshToken, data.refreshExpiresAt); navigate(defaultRouteForRole(claims.role), { replace: true }); }
    finally { setPin(""); }
  }); }
  return <AuthPanel notice={getSessionNotice()} title="Đăng nhập nhân viên" device staff><h2>{device.tenantName}</h2><Feedback message={action.message} /><form onSubmit={submit}><label>Tên đăng nhập<input required autoComplete="off" autoCapitalize="none" disabled={action.busy} value={username} onChange={e => setUsername(e.target.value)} /></label><label>Mã PIN<input type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{4,6}" maxLength={6} required disabled={action.busy} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} /></label><button className="primary" disabled={action.busy}>{action.busy ? "Đang đăng nhập…" : "Đăng nhập ca"}</button><Link to="/device/setup">Đổi gian hàng trên thiết bị</Link></form></AuthPanel>;
}
