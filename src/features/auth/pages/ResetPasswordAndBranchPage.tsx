import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { forgotPassword, resetPassword, validateResetToken } from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

/**
 * Figma AUTH-05 — Quên mật khẩu (POST /forgot-password), Kiểm tra Token (GET /reset-password/validate)
 * & Đặt lại mật khẩu mới (POST /reset-password, Atomic Consume).
 */
export function ResetPasswordAndBranchPage() {
  // Step 1: Request email link
  const [email, setEmail] = useState("");
  const [forgotMsg, setForgotMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);

  // Step 2: Validate token & reset password
  const [token, setToken] = useState("");
  const [tokenValidMsg, setTokenValidMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setForgotMsg(null);
    if (!email.trim()) return;
    setSendingEmail(true);
    try {
      await forgotPassword(email.trim());
      setForgotMsg({
        type: "ok",
        text: "Nếu email đã đăng ký, hệ thống đã gửi liên kết / mã đặt lại mật khẩu có hiệu lực 30 phút.",
      });
    } catch (err) {
      setForgotMsg({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể gửi yêu cầu khôi phục mật khẩu.",
      });
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleValidateToken() {
    setTokenValidMsg(null);
    if (!token.trim()) return;
    try {
      const res = await validateResetToken(token.trim());
      setTokenValidMsg({
        type: res.valid ? "ok" : "err",
        text: res.message || (res.valid ? "Token hợp lệ, bạn có thể nhập mật khẩu mới." : "Token không hợp lệ."),
      });
    } catch (err) {
      setTokenValidMsg({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể kiểm tra token.",
      });
    }
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (newPassword.length < 8) {
      setStatusMsg({
        type: "err",
        text: "Mật khẩu mới phải tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt (@$!%*?&).",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatusMsg({ type: "err", text: "Mật khẩu nhập lại không khớp." });
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword({ token: token.trim(), newPassword });
      setStatusMsg({ type: "ok", text: "Đổi mật khẩu thành công và đã thu hồi toàn bộ phiên đăng nhập cũ." });
      setToken("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof ApiError ? err.message : "Token không hợp lệ hoặc đã được sử dụng.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col lg:flex-row items-start justify-center gap-8 p-6 lg:p-16">
      {/* Left Card: Request Forgot Password Email */}
      <form
        onSubmit={(e) => void handleForgot(e)}
        className="w-full max-w-[460px] bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-[0_12px_32px_-4px_rgba(15,23,41,0.12)] p-8 space-y-4"
      >
        <Badge status="info">Bước 1 • Gửi liên kết khôi phục</Badge>
        <h1 className="text-xl font-semibold text-slate-900">Quên mật khẩu Chủ cửa hàng</h1>
        <p className="text-xs text-slate-600">
          Nhập email đã đăng ký tài khoản chủ quán để nhận mã/liên kết đặt lại mật khẩu qua{" "}
          <code>POST /api/v1/auth/forgot-password</code>.
        </p>
        <Input
          id="fp-email"
          label="Email đăng nhập"
          type="email"
          placeholder="owner@bfcoffee.vn"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        {forgotMsg && (
          <p
            className={`text-xs px-3 py-2 rounded-lg ${
              forgotMsg.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
            }`}
          >
            {forgotMsg.text}
          </p>
        )}
        <Button type="submit" disabled={sendingEmail} className="w-full">
          {sendingEmail ? "Đang gửi..." : "Gửi yêu cầu đặt lại mật khẩu"}
        </Button>
        <div className="text-xs text-center pt-2">
          <Link to="/login" className="text-[var(--color-bg-primary,#0070f4)] font-medium hover:underline">
            ← Quay lại trang đăng nhập
          </Link>
        </div>
      </form>

      {/* Right Card: Validate Token & Reset Password */}
      <form
        onSubmit={(e) => void handleReset(e)}
        className="w-full max-w-[500px] bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-[0_12px_32px_-4px_rgba(15,23,41,0.12)] p-8 space-y-4"
      >
        <Badge status="warning">Bước 2 • Token chỉ dùng 1 lần (Atomic Consume)</Badge>
        <h2 className="text-xl font-semibold text-slate-900">Đặt lại mật khẩu mới</h2>
        <div className="flex items-end gap-2">
          <Input
            id="rst-token"
            label="Mã xác nhận (Token từ Email)"
            placeholder="Nhập token đặt lại mật khẩu..."
            value={token}
            onChange={(e) => setToken(e.target.value)}
            required
          />
          <Button variant="secondary" onClick={() => void handleValidateToken()} className="shrink-0">
            Kiểm tra
          </Button>
        </div>
        {tokenValidMsg && (
          <p
            className={`text-xs px-3 py-2 rounded-lg ${
              tokenValidMsg.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
            }`}
          >
            {tokenValidMsg.text}
          </p>
        )}
        <Input
          id="rst-new-pass"
          label="Mật khẩu mới"
          type="password"
          placeholder="Ít nhất 8 ký tự (Hoa, thường, số, @$!%*?&)"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
        <Input
          id="rst-confirm-pass"
          label="Nhập lại mật khẩu mới"
          type="password"
          placeholder="••••••••••••"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
        {statusMsg && (
          <p
            className={`text-xs px-3 py-2 rounded-lg ${
              statusMsg.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
            }`}
          >
            {statusMsg.text}
          </p>
        )}
        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? "Đang xử lý..." : "Xác nhận đổi mật khẩu & Thu hồi phiên cũ"}
        </Button>
      </form>
    </div>
  );
}
