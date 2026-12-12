import { useState } from "react";
import { Link } from "react-router";
import { Building2, KeyRound, LogOut, ShieldCheck, UserCircle2, Users } from "lucide-react";
import { switchTenant } from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { startSession } from "@/shared/auth/session";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";

/**
 * Hồ sơ tài khoản đang đăng nhập (User Profile, Tenant/Branch hiện tại, Switch Tenant & Bảo mật phiên).
 */
export function AccountProfilePage() {
  const session = useSession();
  const logout = useLogout("/login");
  const [switchNotice, setSwitchNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  if (!session) return null;

  const { claims, profile } = session;
  const expiresAtText = new Date(claims.expiresAt).toLocaleString("vi-VN");
  const availableTenants = profile?.availableTenants ?? [];

  async function handleSwitchTenant(tenantId: string, tenantName: string, tenantCode: string) {
    setSwitchNotice(null);
    setSwitchingId(tenantId);
    try {
      const res = await switchTenant(tenantId);
      startSession(res.accessToken, Date.now(), {
        ...profile,
        tenantCode,
        tenantName,
      });
      setSwitchNotice({ type: "ok", text: `Đã chuyển sang gian hàng "${tenantName}" (${tenantCode}).` });
    } catch (err) {
      setSwitchNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể chuyển gian hàng.",
      });
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hồ sơ tài khoản đang đăng nhập</h1>
          <p className="text-sm text-slate-600">
            Thông tin phiên xác thực JWT RSA-256 và gian hàng đang hoạt động
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/employees">
            <Button size="sm" variant="secondary">
              <Users className="w-4 h-4" /> Quản lý nhân viên
            </Button>
          </Link>
          <Button size="sm" variant="danger" onClick={() => void logout()}>
            <LogOut className="w-4 h-4" /> Đăng xuất (Thu hồi token)
          </Button>
        </div>
      </div>

      {/* Main Profile Card */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-slate-100">
          <div className="h-14 w-14 rounded-2xl bg-[var(--color-bg-primary-soft,#eff6ff)] text-[var(--color-bg-primary,#0070f4)] flex items-center justify-center">
            <UserCircle2 className="w-9 h-9" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {profile?.fullName || profile?.email || ROLE_LABELS[claims.role]}
              </h2>
              <Badge status="info">
                {ROLE_LABELS[claims.role]} ({claims.role})
              </Badge>
              {profile?.status && <Badge status="success">{profile.status}</Badge>}
            </div>
            <p className="text-sm text-slate-600">{profile?.email ?? profile?.username ?? "Định danh từ JWT"}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs text-slate-500">User ID (JWT sub)</p>
            <p className="font-mono text-xs font-semibold text-slate-900 break-all">{claims.subject}</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs text-slate-500">Gian hàng hiện tại (Tenant)</p>
            <p className="font-semibold text-slate-900">
              {profile?.tenantName ? `${profile.tenantName} (${profile.tenantCode})` : "Đang hoạt động"}
            </p>
            <p className="font-mono text-[11px] text-slate-500 break-all">ID: {claims.tenantId}</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs text-slate-500">Chi nhánh (Branch ID)</p>
            <p className="font-mono text-xs font-semibold text-slate-900 break-all">
              {claims.branchId ?? "Cấp gian hàng (Chưa gán chi nhánh riêng)"}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Hạn phiên JWT
            </p>
            <p className="font-semibold text-slate-900">{expiresAtText}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link to="/forgot-password">
            <Button size="sm" variant="secondary">
              <KeyRound className="w-4 h-4" /> Đổi / Đặt lại mật khẩu
            </Button>
          </Link>
        </div>
      </div>

      {/* Multi-tenant switcher (if owner has multiple stores) */}
      {availableTenants.length > 0 && (
        <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[var(--color-bg-primary,#0070f4)]" />
            <h2 className="text-base font-semibold text-slate-900">
              Danh sách Gian hàng thuộc sở hữu (POST /api/v1/auth/switch-tenant)
            </h2>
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
                    <p className="text-xs text-slate-500 font-mono">
                      {t.tenantCode} • {t.id}
                    </p>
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
