import { getSessionNotice } from "@/shared/auth/session";
import { useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { decodeJwtClaims } from "@/shared/auth/jwt";
import { isSessionActive, startSession, endSession } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { useLogout } from "@/shared/auth/useLogout";
import { defaultRouteForRole } from "@/shared/auth/roles";
import { AuthPanel, Feedback } from "@/shared/ui/AuthPanel";
import { useAction } from "@/shared/lib/use-action";
import { loginOwner, switchTenant, type OwnerLogin } from "@/features/auth/api/auth-api";
export function OwnerLoginPage() {
  const session = useSession(); const navigate = useNavigate(); const { logout, pending: loggingOut } = useLogout("/login"); const action = useAction(); const chooser = useRef(false);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [data, setData] = useState<OwnerLogin | null>(null); const [selected, setSelected] = useState("");
  if (isSessionActive(session) && !chooser.current) return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void action.run(async signal => {
    try {
      const result = await loginOwner({ email: email.trim(), password }, signal); const claims = decodeJwtClaims(result.accessToken);
      if (claims.role !== "OWNER" || claims.tenantId !== result.currentTenant.id) throw new Error("Ngữ cảnh đăng nhập không hợp lệ.");
      if (!result.availableTenants.length) { endSession(); action.setMessage("Không có gian hàng khả dụng. Vui lòng liên hệ hỗ trợ."); return; }
      if (!result.availableTenants.some(t => t.id === result.currentTenant.id)) throw new Error("Gian hàng hiện tại không hợp lệ.");
      chooser.current = result.availableTenants.length > 1; setData(result); setSelected(result.currentTenant.id); startSession(result.accessToken, Date.now(), result.currentTenant.tenantName);
      if (!chooser.current) navigate("/admin/dashboard", { replace: true });
    } finally { setPassword(""); }
  }); }
  const choosing = chooser.current && isSessionActive(session) && data;
  return <AuthPanel notice={getSessionNotice()} title="Đăng nhập Web Admin"><Feedback message={action.message} />{choosing ? <form onSubmit={event => { event.preventDefault(); void action.run(async () => {
    if (!data.availableTenants.some(t => t.id === selected)) throw new Error("Lựa chọn không hợp lệ.");
    if (selected !== data.currentTenant.id) { const result = await switchTenant(selected); const claims = decodeJwtClaims(result.accessToken); if (result.currentTenant.id !== selected || claims.tenantId !== selected || claims.role !== "OWNER") throw new Error("Ngữ cảnh không hợp lệ."); startSession(result.accessToken, Date.now(), result.currentTenant.tenantName); }
    chooser.current = false; navigate("/admin/dashboard", { replace: true });
  }); }}><label>Gian hàng làm việc<select value={selected} disabled={action.busy} onChange={e => setSelected(e.target.value)}>{data.availableTenants.map(t => <option key={t.id} value={t.id}>{t.tenantName} ({t.tenantCode})</option>)}</select></label><button className="primary" disabled={action.busy}>{action.busy ? "Đang chuyển…" : "Tiếp tục"}</button><button type="button" disabled={action.busy || loggingOut} onClick={() => void logout()}>{loggingOut ? "Đang đăng xuất…" : "Đăng xuất"}</button></form> : <form onSubmit={submit}><label>Email<input type="email" autoComplete="username" required value={email} disabled={action.busy} onChange={e => setEmail(e.target.value)} /></label><label>Mật khẩu<input type="password" autoComplete="current-password" required value={password} disabled={action.busy} onChange={e => setPassword(e.target.value)} /></label><button className="primary" disabled={action.busy}>{action.busy ? "Đang đăng nhập…" : "Đăng nhập"}</button><Link to="/forgot-password">Quên mật khẩu?</Link></form>}</AuthPanel>;
}
