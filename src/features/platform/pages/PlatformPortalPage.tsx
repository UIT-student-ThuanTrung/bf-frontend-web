import { useState, type FormEvent } from "react";
import { ShieldAlert, Building2, FileSearch } from "lucide-react";
import {
  listPlatformAuditLogs,
  listPlatformTenants,
  platformLogin,
  platformVerify2Fa,
  updatePlatformTenantStatus,
  type PlatformAuditLogItem,
  type PlatformTenantSummary,
} from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { startSession } from "@/shared/auth/session";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

/**
 * Cổng Quản trị Nền tảng (SUPER_ADMIN) — nối trực tiếp PlatformAuthController (2FA),
 * PlatformTenantController (/api/v1/platform/tenants) & PlatformAuditLogController (/api/v1/platform/audit-logs).
 */
export function PlatformPortalPage() {
  const [step, setStep] = useState<"LOGIN" | "MFA" | "DASHBOARD">("LOGIN");
  const [usernameOrEmail, setUsernameOrEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tempToken, setTempToken] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [tab, setTab] = useState<"tenants" | "audit">("tenants");
  const [tenants, setTenants] = useState<PlatformTenantSummary[]>([]);
  const [logs, setLogs] = useState<PlatformAuditLogItem[]>([]);

  async function loadDashboard() {
    try {
      const [tRes, lRes] = await Promise.all([listPlatformTenants(), listPlatformAuditLogs()]);
      setTenants(tRes.content ?? []);
      setLogs(lRes.content ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể tải dữ liệu Platform Admin.");
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await platformLogin({ usernameOrEmail: usernameOrEmail.trim(), password });
      setTempToken(res.tempToken);
      setStep("MFA");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Đăng nhập Platform Admin thất bại.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify2Fa(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await platformVerify2Fa({ tempToken, code: mfaCode.trim() });
      try {
        startSession(res.accessToken);
      } catch {
        // SUPER_ADMIN JWT may not carry tenant_id claim; still proceed with dashboard fetch if needed
      }
      setStep("DASHBOARD");
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Mã xác thực 2FA không hợp lệ.");
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleTenant(t: PlatformTenantSummary) {
    const nextStatus = t.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const reason = window.prompt(`Nhập lý do chuyển trạng thái "${t.tenantName}" sang ${nextStatus}:`, "Kiểm tra vận hành");
    if (!reason) return;
    try {
      await updatePlatformTenantStatus(t.id, nextStatus, reason);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể cập nhật trạng thái gian hàng.");
    }
  }

  if (step !== "DASHBOARD") {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl p-8 space-y-5 shadow-2xl">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-[var(--color-bg-primary,#0070f4)]" />
            <h1 className="text-xl font-bold text-slate-900">Platform Super Admin (2FA)</h1>
          </div>

          {step === "LOGIN" ? (
            <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
              <Input
                id="pl-user"
                label="Tài khoản SUPER_ADMIN"
                value={usernameOrEmail}
                onChange={(e) => setUsernameOrEmail(e.target.value)}
                required
              />
              <Input
                id="pl-pass"
                label="Mật khẩu"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              {error && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? "Đang xác thực..." : "Tiếp tục bước 2FA"}
              </Button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerify2Fa(e)} className="space-y-4">
              <Badge status="warning">Xác thực TOTP 6 chữ số (POST /api/v1/platform/auth/verify-2fa)</Badge>
              <Input
                id="pl-mfa"
                label="Mã xác thực 2FA (6 số)"
                maxLength={6}
                placeholder="123456"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                required
              />
              {error && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? "Đang xác minh..." : "Đăng nhập Platform Portal"}
              </Button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas,#f8fafc)]">
      <header className="bg-slate-900 text-white px-6 py-3.5 flex items-center justify-between">
        <span className="font-bold text-base">BF Platform Super Admin (US-58)</span>
        <div className="flex gap-2">
          <Button size="sm" variant={tab === "tenants" ? "primary" : "secondary"} onClick={() => setTab("tenants")}>
            <Building2 className="w-4 h-4" /> Gian hàng ({tenants.length})
          </Button>
          <Button size="sm" variant={tab === "audit" ? "primary" : "secondary"} onClick={() => setTab("audit")}>
            <FileSearch className="w-4 h-4" /> Audit Logs ({logs.length})
          </Button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-4">
        {error && <p className="text-xs text-red-600 bg-red-50 px-4 py-2.5 rounded-lg">{error}</p>}

        {tab === "tenants" ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Quản lý Gian hàng Toàn nền tảng</h2>
            {tenants.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">Chưa có gian hàng nào.</p>
            ) : (
              <div className="space-y-2.5">
                {tenants.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {t.tenantName} <span className="text-xs font-mono text-slate-500">({t.tenantCode})</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Gói: {t.subscriptionPlan ?? "FREE"} {t.ownerEmail ? `• ${t.ownerEmail}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge status={t.status === "ACTIVE" ? "success" : "danger"}>{t.status}</Badge>
                      <Button size="sm" variant="secondary" onClick={() => void handleToggleTenant(t)}>
                        {t.status === "ACTIVE" ? "Tạm khóa" : "Mở khóa"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Nhật ký Kiểm toán Nền tảng (Audit Logs)</h2>
            {logs.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">Chưa có bản ghi kiểm toán nào.</p>
            ) : (
              <div className="space-y-2">
                {logs.map((l) => (
                  <div key={l.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">{l.action}</p>
                      <p className="text-slate-500">
                        {l.actorEmail ?? "SUPER_ADMIN"} {l.detail ? `• ${l.detail}` : ""}
                      </p>
                    </div>
                    <span className="text-slate-400">{l.createdAt ?? ""}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
