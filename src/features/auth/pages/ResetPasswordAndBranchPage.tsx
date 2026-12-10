import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { resetPassword } from "@/features/auth/api/auth-api";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { ApiError } from "@/shared/api/client";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

/**
 * Figma AUTH-05 — Quên/Đặt lại Mật khẩu (Atomic Consume Token) & Chọn Quán/Chi nhánh (US-01 / Multi-branch).
 */
export function ResetPasswordAndBranchPage() {
  const navigate = useNavigate();
  const { branchId, branches, setBranchId } = useActiveBranch();

  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (newPassword.length < 6) {
      setStatusMsg({ type: "err", text: "Mật khẩu mới phải có ít nhất 6 ký tự." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatusMsg({ type: "err", text: "Mật khẩu nhập lại không khớp." });
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword({ token: token.trim(), newPassword });
      setStatusMsg({ type: "ok", text: "Đổi mật khẩu thành công và đã thu hồi các phiên đăng nhập cũ." });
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
    <div className="min-h-screen bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col lg:flex-row items-center justify-center gap-8 p-6 lg:p-16">
      {/* Left Card: Reset Password (Atomic Consume) */}
      <form
        onSubmit={handleReset}
        className="w-full max-w-[500px] bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-[0_12px_32px_-4px_rgba(15,23,41,0.12)] p-8 space-y-4"
      >
        <Badge status="warning">Token đặt lại chỉ dùng 1 lần (Atomic Consume)</Badge>
        <h1 className="text-xl font-semibold text-slate-900">Đặt lại mật khẩu mới</h1>
        <Input
          id="rst-token"
          label="Email / Mã xác nhận (OTP / Token)"
          placeholder="RST-8942-X91A"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          required
        />
        <Input
          id="rst-new-pass"
          label="Mật khẩu mới"
          type="password"
          placeholder="••••••••••••"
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

      {/* Right Card: Multi-branch / Store Selector */}
      <div className="w-full max-w-[540px] bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-[0_12px_32px_-4px_rgba(15,23,41,0.12)] p-8 space-y-4">
        <Badge status="success">US-01 • Chủ sở hữu nhiều cửa hàng</Badge>
        <h2 className="text-xl font-semibold text-slate-900">Chọn Quán &amp; Chi nhánh làm việc</h2>

        <div className="space-y-3">
          {branches.map((b) => {
            const active = b.branchId === branchId;
            return (
              <button
                key={b.branchId}
                type="button"
                onClick={() => setBranchId(b.branchId)}
                className={`w-full flex items-center justify-between px-4 py-3.5 rounded-[var(--radius-lg,12px)] text-left transition-all ${
                  active
                    ? "bg-[var(--color-bg-primary-soft,#eff6ff)] border-2 border-[var(--color-bg-primary,#0070f4)]"
                    : "bg-[var(--color-bg-canvas,#f8fafc)] border border-[var(--color-border-default,#e2e8f0)] hover:border-slate-300"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">BF Coffee &amp; Kitchen</p>
                  <p className="text-xs text-slate-600">
                    {b.branchName} {b.address ? `• ${b.address}` : ""}
                  </p>
                </div>
                <Badge status={active ? "success" : "neutral"}>{active ? "Đang chọn" : "OWNER"}</Badge>
              </button>
            );
          })}
        </div>

        <Button className="w-full" onClick={() => navigate("/admin/menu")}>
          Vào trang Quản trị / POS
        </Button>
      </div>
    </div>
  );
}
