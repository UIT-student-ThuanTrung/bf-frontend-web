import { getSessionNotice } from "@/shared/auth/session";
import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { decodeJwtClaims } from "@/shared/auth/jwt";
import { isSessionActive, startSession } from "@/shared/auth/session";
import { defaultRouteForRole } from "@/shared/auth/roles";
import { useSession } from "@/shared/auth/useSession";
import { useAction } from "@/shared/lib/use-action";
import { AuthPanel, Feedback } from "@/shared/ui/AuthPanel";
import { platformLogin, setupMfa, verifyMfa } from "@/features/platform/api/platform-api";
export function PlatformLoginPage() {
  const session = useSession(); const navigate = useNavigate(); const action = useAction(); const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [code, setCode] = useState(""); const [challenge, setChallenge] = useState<{ token: string; initial: boolean } | null>(null); const [secret, setSecret] = useState("");
  function clear() { setChallenge(null); setSecret(""); setCode(""); setPassword(""); }
  if (isSessionActive(session)) return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void action.run(async signal => {
    try {
      if (!challenge) { const result = await platformLogin(username.trim(), password, signal); if (!result.mfaRequired) throw new Error("Trạng thái xác thực không hợp lệ."); setChallenge({ token: result.tempToken, initial: result.setupRequired }); if (result.setupRequired) { const factor = await setupMfa(result.tempToken, signal); setSecret(factor.secret); } }
      else { const result = await verifyMfa(challenge.token, code, challenge.initial, signal); const claims = decodeJwtClaims(result.accessToken); if (claims.profile !== "platform") throw new Error("Phiên quản trị không hợp lệ."); clear(); startSession(result.accessToken); navigate("/platform/tenants", { replace: true }); }
    } catch (error) { clear(); throw error; }
    finally { setPassword(""); setCode(""); }
  }); }
  return <AuthPanel notice={getSessionNotice()} title="Đăng nhập quản trị nền tảng"><Feedback message={action.message} /><form onSubmit={submit}>{challenge ? <>{challenge.initial && <><p>Thêm tài khoản vào ứng dụng xác thực bằng khóa thủ công bên dưới. Chỉ sử dụng cho thiết lập lần đầu được máy chủ cho phép.</p><p className="break-all"><strong>Khóa thiết lập: </strong>{secret}</p></>}<label>Mã xác thực<input type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} required disabled={action.busy} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /></label><button className="primary" disabled={action.busy || (challenge.initial && !secret)}>{action.busy ? "Đang xác thực…" : "Xác nhận mã xác thực"}</button><button type="button" disabled={action.busy} onClick={clear}>Hủy và đăng nhập lại</button></> : <><label>Email hoặc tên đăng nhập<input required autoComplete="username" disabled={action.busy} value={username} onChange={e => setUsername(e.target.value)} /></label><label>Mật khẩu<input type="password" autoComplete="current-password" required disabled={action.busy} value={password} onChange={e => setPassword(e.target.value)} /></label><button className="primary" disabled={action.busy}>{action.busy ? "Đang đăng nhập…" : "Tiếp tục"}</button></>}</form></AuthPanel>;
}
