import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Building2, KeyRound, Lock, LogOut, RefreshCw, ShieldCheck, UserCircle2, Users } from "lucide-react";
import { enrollReceiptApprovalPin, switchTenant } from "@/features/auth/api/auth-api";
import { OwnerMfaProfile } from "@/features/auth/components/OwnerMfaProfile";
import { env } from "@/shared/config/env";
import { ApiError, ensureSessionFresh } from "@/shared/api/client";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { hasValidRefreshToken, startSession } from "@/shared/auth/session";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

/**
 * Hồ sơ tài khoản đang đăng nhập — hiển thị tên thân thiện (không phơi UUID ra giao diện chính),
 * hỗ trợ Chuyển gian hàng, Gia hạn phiên nhân viên & Đăng ký PIN duyệt phiếu nhập kho.
 */
export function AccountProfilePage() {
  const session = useSession();
  const { branch } = useActiveBranch();
  const { logout, pending: loggingOut } = useLogout("/login");

  const [copyNotice, setCopyNotice] = useState("");
  const [switchNotice, setSwitchNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  // Receipt approval PIN enrollment (ReceiptApprovalController PUT /api/v1/auth/receipt-approvals/pin)
  const [currentCredential, setCurrentCredential] = useState("");
  const [newApprovalPin, setNewApprovalPin] = useState("");
  const [pinNotice, setPinNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingPin, setSavingPin] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  if (!session) return null;

  const { claims, profile } = session;
  const renewable = hasValidRefreshToken(session);
  const expiresAtText = new Date(claims.expiresAt).toLocaleString("vi-VN");
  const availableTenants = profile?.availableTenants ?? [];
  const displayName = profile?.fullName?.trim() || profile?.email || profile?.username || ROLE_LABELS[claims.role];
  const displayBranchName =
    branch?.branchName || (claims.branchId ? "Chi nhánh mặc định" : "Toàn gian hàng");
  const displayTenantName = profile?.tenantName
    ? `${profile.tenantName}${profile.tenantCode ? ` (${profile.tenantCode})` : ""}`
    : "Gian hàng hiện tại";

  async function handleSwitchTenant(tenantId: string, tenantName: string, tenantCode: string) {
    setSwitchNotice(null);
    setSwitchingId(tenantId);
    try {
      const res = await switchTenant(tenantId);
      startSession(res.accessToken, Date.now(), {
        ...profile,
        tenantCode,
        tenantName,
      }, undefined, true);
      setSwitchNotice({ type: "ok", text: `Đã chuyển sang gian hàng "${tenantName}".` });
    } catch (err) {
      setSwitchNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể chuyển gian hàng.",
      });
    } finally {
      setSwitchingId(null);
    }
  }

  async function handleEnrollPin(e: FormEvent) {
    e.preventDefault();
    setPinNotice(null);
    if (!/^\d{4}$/.test(newApprovalPin.trim())) {
      setPinNotice({ type: "err", text: "Mã PIN duyệt phiếu nhập kho phải gồm đúng 4 chữ số." });
      return;
    }
    setSavingPin(true);
    try {
      await enrollReceiptApprovalPin({
        currentCredential: currentCredential.trim(),
        newPin: newApprovalPin.trim(),
      });
      setCurrentCredential("");
      setNewApprovalPin("");
      setPinNotice({ type: "ok", text: "Đã đăng ký / cập nhật PIN duyệt phiếu nhập kho thành công." });
    } catch (err) {
      setPinNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể cập nhật PIN duyệt phiếu nhập kho.",
      });
    } finally {
      setSavingPin(false);
    }
  }

  async function handleRefreshStaff() {
    if (!renewable) return;
    setRefreshing(true);
    try {
      await ensureSessionFresh(true);
      setSwitchNotice({ type: "ok", text: "Đã gia hạn phiên làm việc nhân viên thành công." });
    } catch (err) {
      setSwitchNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể gia hạn phiên nhân viên.",
      });
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hồ sơ tài khoản đang đăng nhập</h1>
          <p className="text-sm text-slate-600">Quản lý thông tin tài khoản, gian hàng và bảo mật phiên làm việc</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/employees">
            <Button size="sm" variant="secondary">
              <Users className="w-4 h-4" /> Quản lý nhân viên
            </Button>
          </Link>
          <Button size="sm" variant="danger" disabled={loggingOut} onClick={() => void logout()}>
            <LogOut className="w-4 h-4" /> Đăng xuất
          </Button>
        </div>
      </div>

      {/* Main Profile Card */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-5">
        <div className="flex items-start gap-4 pb-4 border-b border-slate-100">
          <div className="h-14 w-14 shrink-0 rounded-2xl bg-[var(--color-bg-primary-soft,#eff6ff)] text-[var(--color-bg-primary,#0070f4)] flex items-center justify-center">
            <UserCircle2 className="w-9 h-9" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-slate-900 break-words leading-snug">{displayName}</h2>
              <Badge status="info">
                {ROLE_LABELS[claims.role]}
              </Badge>
              {profile?.status && <Badge status="success">{profile.status === "ACTIVE" ? "Đang hoạt động" : "Chưa hoạt động"}</Badge>}
            </div>
            <p className="text-sm text-slate-600 break-all">{profile?.email ?? profile?.username ?? "—"}</p>
          </div>
        </div>

        {/* User-friendly fields (names, NOT raw UUIDs) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs text-slate-500">Cửa hàng / Gian hàng hiện tại</p>
            <p className="font-semibold text-slate-900">{displayTenantName}</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs text-slate-500">Chi nhánh làm việc</p>
            <p className="font-semibold text-slate-900">{displayBranchName}</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs text-slate-500">Vai trò &amp; Quyền hạn</p>
            <p className="font-semibold text-slate-900">
              {ROLE_LABELS[claims.role]}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Hạn phiên đăng nhập
            </p>
            <p className="font-semibold text-slate-900">{expiresAtText}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link to="/forgot-password">
            <Button size="sm" variant="secondary">
              <KeyRound className="w-4 h-4" /> Đổi / Đặt lại mật khẩu
            </Button>
          </Link>
          {renewable && (
            <Button size="sm" variant="ghost" disabled={refreshing} onClick={() => void handleRefreshStaff()}>
              <RefreshCw className="w-4 h-4" /> {refreshing ? "Đang gia hạn..." : "Gia hạn phiên ca làm việc"}
            </Button>
          )}
        </div>

        {/* Collapsible technical IDs for developers/admins */}
        <details className="text-xs text-slate-500 pt-2 border-t border-slate-100">
          <summary className="cursor-pointer font-medium text-slate-600 hover:text-slate-900">
            Mã tra cứu khi cần hỗ trợ
          </summary><p>Chỉ chia sẻ các mã này với bộ phận hỗ trợ khi cần kiểm tra sự cố.</p>
          <div className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[11px] bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div className="break-all">
              <span className="text-slate-400">Tài khoản:</span> {claims.subject}
            </div>
            <div className="break-all">
              <span className="text-slate-400">Gian hàng:</span> {claims.tenantId}
            </div>
            <div className="break-all">
              <span className="text-slate-400">Chi nhánh:</span> {claims.branchId ?? "—"}
            </div>
          </div>
          <button type="button" className="mt-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText([
                  "Tài khoản: " + claims.subject, "Gian hàng: " + claims.tenantId,
                  "Chi nhánh: " + (claims.branchId ?? "Chưa chọn"),
                ].join("\n"));
                setCopyNotice("Đã sao chép mã hỗ trợ.");
              } catch {
                setCopyNotice("Không thể sao chép tự động. Hãy chọn và sao chép các mã ở trên.");
              }
            }}>Sao chép mã hỗ trợ</button>
          <p role="status" className="mt-1 text-sm">{copyNotice}</p>
        </details>
      </div>

      {claims.role === "OWNER" && env.VITE_OWNER_MFA_ENABLED === "true" && <OwnerMfaProfile />}

      {/* Receipt Approval PIN Enrollment (OWNER / MANAGER) */}
      {(claims.role === "OWNER" || claims.role === "MANAGER") && (
        <form
          onSubmit={(e) => void handleEnrollPin(e)}
          className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-[var(--color-bg-primary,#0070f4)]" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Đăng ký mã PIN duyệt phiếu nhập kho</h2>
              <p className="text-xs text-slate-500">
                Dùng khi quản lý/chủ quán phê duyệt chênh lệch giá hoặc điều chỉnh phiếu nhập kho
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="pin-curr-cred"
              label="Mật khẩu (hoặc PIN hiện tại)"
              type="password"
              placeholder="Nhập mật khẩu đăng nhập hiện tại"
              value={currentCredential}
              onChange={(e) => setCurrentCredential(e.target.value)}
              required
            />
            <Input
              id="pin-new-approval"
              label="Mã PIN duyệt phiếu mới (4 chữ số)"
              type="password"
              maxLength={4}
              placeholder="Ví dụ: 2580"
              value={newApprovalPin}
              onChange={(e) => setNewApprovalPin(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>

          {pinNotice && (
            <p
              className={`text-xs px-3 py-2 rounded-lg ${
                pinNotice.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
              }`}
            >
              {pinNotice.text}
            </p>
          )}

          <Button type="submit" size="sm" disabled={savingPin}>
            {savingPin ? "Đang lưu..." : "Lưu mã PIN duyệt phiếu"}
          </Button>
        </form>
      )}

      {/* Multi-tenant switcher */}
      {availableTenants.length > 0 && (
        <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[var(--color-bg-primary,#0070f4)]" />
            <h2 className="text-base font-semibold text-slate-900">Danh sách Gian hàng thuộc sở hữu</h2>
          </div>

          {switchNotice && (
            <p
              className={`text-xs px-3 py-2 rounded-lg ${
                switchNotice.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
              }`}
            >
              {switchNotice.text}
            </p>
          )}

          <div className="space-y-2.5">
            {availableTenants.map((t) => {
              const isCurrent = t.id === claims.tenantId;
              return (
                <div
                  key={t.id}
                  className={`flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border ${
                    isCurrent ? "bg-blue-50/70 border-[var(--color-bg-primary,#0070f4)]" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">{t.tenantName}</p>
                    <p className="text-xs text-slate-500">Mã quán: {t.tenantCode}</p>
                  </div>
                  {isCurrent ? (
                    <Badge status="success">Đang làm việc</Badge>
                  ) : (
                    <Button
                      size="sm"
                      disabled={switchingId === t.id}
                      onClick={() => void handleSwitchTenant(t.id, t.tenantName, t.tenantCode)}
                    >
                      {switchingId === t.id ? "Đang chuyển..." : "Chuyển sang quán này"}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
