import { getSessionNotice } from "@/shared/auth/session";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { endSession } from "@/shared/auth/session";
import { errorMessage } from "@/shared/api/client";
import { useAction } from "@/shared/lib/use-action";
import { AuthPanel, Feedback } from "@/shared/ui/AuthPanel";
import { forgotPassword, resetPassword, validateReset } from "@/features/auth/api/auth-api";
const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
export function RecoveryPage() {
  const location = useLocation(); const resetting = location.pathname === "/reset-password"; const action = useAction();
  const [token, setToken] = useState(() => new URLSearchParams(location.search).get("token") ?? ""); const [valid, setValid] = useState(false); const [checking, setChecking] = useState(false); const [linkError, setLinkError] = useState(""); const [attempt, setAttempt] = useState(0);
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [confirm, setConfirm] = useState(""); const [success, setSuccess] = useState("");
  useEffect(() => { const incoming = new URLSearchParams(location.search).get("token"); if (resetting && incoming) { setToken(incoming); window.history.replaceState(window.history.state, "", location.pathname); } if (!resetting) { setToken(""); setValid(false); } }, [location.key, location.pathname, location.search, resetting]);
  useEffect(() => {
    if (!resetting || !token) return; let cancelled = false; const controller = new AbortController(); setChecking(true); setValid(false); setLinkError("");
    void validateReset(token, controller.signal).then(result => { if (!cancelled) { setValid(result.valid); if (!result.valid) setLinkError("Liên kết không hợp lệ, đã hết hạn hoặc đã sử dụng. Hãy yêu cầu liên kết mới."); } }).catch(error => { if (!cancelled) setLinkError(errorMessage(error)); }).finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [token, resetting, attempt]);
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void action.run(async signal => {
    if (!resetting) { await forgotPassword(email.trim(), signal); setSuccess("Nếu thông tin phù hợp, hệ thống sẽ gửi hướng dẫn khôi phục qua email."); return; }
    if (!valid || !token) return;
    if (password !== confirm) { action.setMessage("Mật khẩu nhập lại chưa khớp."); return; }
    if (!passwordPattern.test(password) || password.length > 100) { action.setMessage("Mật khẩu cần 8–100 ký tự, có chữ hoa, chữ thường, số và ký tự @$!%*?&."); return; }
    try { await resetPassword(token, password, signal); endSession(); setToken(""); setValid(false); setSuccess("Đã đặt lại mật khẩu. Vui lòng đăng nhập lại."); }
    finally { setPassword(""); setConfirm(""); }
  }); }
  return <AuthPanel notice={getSessionNotice()} title={resetting ? "Đặt lại mật khẩu" : "Khôi phục mật khẩu"}><Feedback message={success} success /><Feedback id="recovery-error" message={action.message} />{resetting && checking && <p role="status">Đang kiểm tra liên kết…</p>}{resetting && !token && !success && <p role="alert">Liên kết không còn khả dụng trong phiên này. Hãy mở lại liên kết trong email hoặc yêu cầu liên kết mới.</p>}{linkError && !success && <><Feedback message={linkError} /><button disabled={checking} onClick={() => setAttempt(n => n + 1)}>Kiểm tra lại liên kết</button></>}{!success && (!resetting || valid) && <form onSubmit={submit}>{resetting ? <><label>Mật khẩu mới<input type="password" autoComplete="new-password" aria-describedby="recovery-error" aria-invalid={action.message.includes("8–100")} minLength={8} maxLength={100} required disabled={action.busy} value={password} onChange={e => setPassword(e.target.value)} /></label><label>Nhập lại mật khẩu<input type="password" autoComplete="new-password" aria-describedby="recovery-error" aria-invalid={action.message.includes("khớp")} required disabled={action.busy} value={confirm} onChange={e => setConfirm(e.target.value)} /></label><p>8–100 ký tự, gồm chữ hoa, chữ thường, số và ký tự @$!%*?&.</p></> : <label>Email<input type="email" autoComplete="email" required value={email} disabled={action.busy} onChange={e => setEmail(e.target.value)} /></label>}<button className="primary" disabled={action.busy}>{action.busy ? "Đang gửi…" : resetting ? "Đặt lại mật khẩu" : "Gửi liên kết"}</button></form>}<div className="cp4-actions"><Link to="/login">Đăng nhập</Link>{resetting && <Link to="/forgot-password">Yêu cầu liên kết mới</Link>}</div></AuthPanel>;
}
