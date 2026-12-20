import { getSessionNotice } from "@/shared/auth/session";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { getDeviceConfig, saveDeviceConfig } from "@/shared/device/device-config";
import { isSessionActive } from "@/shared/auth/session";
import { defaultRouteForRole, deviceLoginPath, isDeviceArea } from "@/shared/auth/roles";
import { useSession } from "@/shared/auth/useSession";
import { AuthPanel, Feedback } from "@/shared/ui/AuthPanel";
import { useAction } from "@/shared/lib/use-action";
import { resolveTenant, type TenantInfoResponse } from "@/features/auth/api/auth-api";
export function DeviceSetupPage() {
  const navigate = useNavigate(); const session = useSession(); const action = useAction(); const [code, setCode] = useState(() => getDeviceConfig()?.tenantCode ?? ""); const [info, setInfo] = useState<TenantInfoResponse | null>(null);
  const [params] = useSearchParams();
  const target = params.get("area");
  const loginPath = deviceLoginPath(isDeviceArea(target) ? target : undefined);
  if (isSessionActive(session)) return <AuthPanel notice={getSessionNotice()} title="Thiết bị đang có phiên làm việc" device><p>Không thể đổi gian hàng trong phiên đang hoạt động. Luồng xác nhận có thẩm quyền chưa được tích hợp.</p><Link to={defaultRouteForRole(session.claims.role)}>Quay lại phiên làm việc</Link></AuthPanel>;
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void action.run(async signal => { const normalized = code.trim().toLowerCase(); if (!/^[a-z0-9-]{4,30}$/.test(normalized)) { action.setMessage("Mã gian hàng gồm chữ thường, số, dấu gạch ngang và dài 4–30 ký tự."); return; } setInfo(await resolveTenant(normalized, signal)); }); }
  return <AuthPanel notice={getSessionNotice()} title="Thiết lập thiết bị" device><Feedback message={action.message} />{info ? <><h2>{info.tenantName}</h2><p>Mã gian hàng: {info.tenantCode}</p><p>Xác nhận đây là gian hàng của thiết bị này.</p><div className="cp4-actions"><button className="primary" onClick={() => { saveDeviceConfig(info); navigate(loginPath, { replace: true }); }}>Xác nhận gian hàng</button><button onClick={() => setInfo(null)}>Nhập lại</button></div></> : <form onSubmit={submit}><label>Mã gian hàng<input required autoComplete="off" autoCapitalize="none" value={code} disabled={action.busy} onChange={e => setCode(e.target.value)} /></label><button className="primary" disabled={action.busy}>{action.busy ? "Đang kiểm tra…" : "Tiếp tục"}</button></form>}</AuthPanel>;
}
