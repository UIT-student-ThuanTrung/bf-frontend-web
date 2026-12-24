import { MessageBox } from "@/shared/ui/MessageBox";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { createStore, loginOwner, registerAccount } from "@/features/auth/api/auth-api";
import { startSession } from "@/shared/auth/session";
import { ApiError } from "@/shared/api/client";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.fieldErrors) {
      const details = Object.values(err.fieldErrors).flat().filter(Boolean);
      if (details.length > 0) return `${err.message}: ${details.join("; ")}`;
    }
    return err.message;
  }
  if (err instanceof Error && err.message) return `${fallback} (${err.message})`;
  return fallback;
}

/**
 * Figma AUTH-01 & AUTH-04 — Đăng ký 2 bước khớp TenantRegistrationController (US-01):
 * - Bước 1: POST /api/v1/auth/registration/account (fullName, phone, email) -> userId + registrationProof
 * - Bước 2: POST /api/v1/auth/registration/store + header X-Registration-Proof (userId, storeName, tenantCode, password)
 */
export function RegisterPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Owner personal account
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Step 1 response (needed for Step 2)
  const [registeredUserId, setRegisteredUserId] = useState<string | null>(null);
  const [registrationProof, setRegistrationProof] = useState<string | null>(null);

  // Step 2: Store / Tenant creation
  const [storeName, setStoreName] = useState("");
  const [tenantCode, setTenantCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleStep1Submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanedPhone = phone.replace(/\s+/g, "");
    if (!fullName.trim() || !email.trim() || !/^(0|\+84)[0-9]{9,10}$/.test(cleanedPhone)) {
      setError("Vui lòng nhập họ tên, email hợp lệ và số điện thoại Việt Nam (ví dụ: 0901234567).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerAccount({
        fullName: fullName.trim(),
        phone: cleanedPhone,
        email: email.trim(),
      });
      setRegisteredUserId(res.userId);
      setRegistrationProof(res.registrationProof);
      setStep(2);
    } catch (err) {
      setError(formatApiError(err, "Không thể đăng ký tài khoản ở Bước 1. Kiểm tra kết nối mạng và thử lại."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStep2Submit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!registeredUserId || !registrationProof) {
      setError("Phiên xác thực đã hết hạn. Vui lòng quay lại Bước 1.");
      return;
    }
    const normalizedCode = tenantCode.trim().toLowerCase();
    if (!/^[a-z0-9-]{4,30}$/.test(normalizedCode)) {
      setError("Mã cửa hàng phải dài 4–30 ký tự, chỉ gồm chữ thường (a-z), số (0-9) và dấu gạch ngang (-).");
      return;
    }
    if (password.length < 8 || password.length > 50) {
      setError("Mật khẩu phải từ 8 đến 50 ký tự.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Mật khẩu nhập lại không khớp.");
      return;
    }

    setSubmitting(true);
    try {
      const store = await createStore(
        {
          userId: registeredUserId,
          storeName: storeName.trim(),
          tenantCode: normalizedCode,
          password,
        },
        registrationProof,
      );

      // Tự động đăng nhập ngay sau khi khởi tạo quán thành công
      try {
        const loginRes = await loginOwner({
          email: email.trim(),
          password,
          tenantId: store.tenantId,
        });
        startSession(loginRes.accessToken, Date.now(), {
          fullName: loginRes.user?.fullName ?? fullName.trim(),
          email: loginRes.user?.email ?? email.trim(),
          status: loginRes.user?.status ?? "ACTIVE",
          tenantCode: loginRes.currentTenant?.tenantCode ?? store.tenantCode,
          tenantName: loginRes.currentTenant?.tenantName ?? store.storeName,
          availableTenants: loginRes.availableTenants,
        });
        navigate("/admin/menu", { replace: true });
      } catch {
        navigate("/login", { replace: true });
      }
    } catch (err) {
      setError(formatApiError(err, "Không thể khởi tạo gian hàng. Kiểm tra kết nối mạng và thử lại."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col lg:flex-row">
      {/* Compact Mobile Header — keeps Step Bar + Form + CTA above the fold on mobile */}
      <div className="flex items-center justify-between gap-3 bg-[var(--color-bg-primary,#0070f4)] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-bold">BF F&amp;B</span>
          <span className="text-sm font-semibold">Đăng ký cửa hàng</span>
        </div>
        <Link to="/login" className="text-xs font-semibold text-white underline">
          Đăng nhập ngay
        </Link>
      </div>

      {/* Left Brand Panel (Desktop) — Figma AUTH-01 */}
      <div className="hidden lg:flex bg-[var(--color-bg-primary,#0070f4)] lg:w-[540px] shrink-0 px-16 py-20 flex-col justify-center gap-6 text-white">
        <div className="w-fit">
          <Badge status="neutral">BF F&amp;B Cloud Platform</Badge>
        </div>
        <h1 className="text-3xl font-bold leading-snug">
          Quản lý quán F&amp;B toàn diện
          <br />
          từ POS, Bếp KDS đến Kho &amp; VietQR
        </h1>
        <ul className="space-y-2 text-sm text-blue-50">
          <li>• Thiết lập tài khoản &amp; quán trong 2 bước</li>
          <li>• Hỗ trợ chủ sở hữu nhiều quán &amp; đa chi nhánh</li>
          <li>• Đồng bộ Realtime: Bàn ăn, KDS Bếp/Bar, Máy in &amp; VietQR</li>
        </ul>
        <div className="pt-4 border-t border-blue-400/40 text-xs text-blue-100">
          Đã có tài khoản chủ quán?{" "}
          <Link to="/login" className="font-semibold text-white underline">
            Đăng nhập ngay
          </Link>
        </div>
      </div>

      {/* Right Form Card */}
      <div className="flex-1 flex items-start lg:items-center justify-center p-4 sm:p-6 lg:p-12">
        <div className="w-full max-w-[520px] bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-[0_12px_32px_-4px_rgba(15,23,41,0.12)] p-5 sm:p-8 space-y-5">
          <ol className="grid grid-cols-2 gap-2" aria-label="Tiến trình đăng ký">
            <li className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${step === 2 ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-blue-200 bg-blue-50 text-blue-800"}`}>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${step === 2 ? "bg-emerald-600 text-white" : "bg-[#0070f4] text-white"}`}>{step === 2 ? "✓" : "1"}</span>
              <span>Bước 1: Tài khoản Chủ quán</span>
            </li>
            <li className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${step === 2 ? "border-blue-200 bg-blue-50 text-blue-800" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${step === 2 ? "bg-[#0070f4] text-white" : "bg-slate-200 text-slate-600"}`}>2</span>
              <span>Bước 2: Khởi tạo Cửa hàng</span>
            </li>
          </ol>

          {step === 1 ? (
            <form onSubmit={(e) => void handleStep1Submit(e)} className="space-y-4">
              <h2 className="text-xl font-semibold text-slate-900">Tạo tài khoản Chủ cửa hàng</h2>
              <Input
                id="reg-fullname"
                label="Họ và tên chủ quán"
                placeholder="Nguyễn Văn An"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <Input
                id="reg-email"
                label="Email đăng nhập"
                type="email"
                placeholder="owner@bfcoffee.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                id="reg-phone"
                label="Số điện thoại"
                placeholder="0901234567"
                hint="Định dạng 0xxxxxxxxx hoặc +84xxxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
              {error && <MessageBox tone="error">{error}</MessageBox>}
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? "Đang tạo tài khoản..." : "Tiếp tục sang Bước 2 →"}
              </Button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleStep2Submit(e)} className="space-y-4">
              <h2 className="text-xl font-semibold text-slate-900">Khởi tạo cửa hàng đầu tiên</h2>
              <Input
                id="reg-store-name"
                label="Tên thương hiệu / Quán"
                placeholder="AnLaGhien Coffee"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                required
              />
              <Input
                id="reg-tenant-code"
                label="Mã cửa hàng (Subdomain / Tenant Code)"
                placeholder="anlaghien"
                value={tenantCode}
                onChange={(e) => setTenantCode(e.target.value)}
                hint={`4–30 ký tự thường, số hoặc dấu '-': ${tenantCode.trim().toLowerCase() || "ten-quan"}.bfpos.vn`}
                required
              />
              <Input
                id="reg-password"
                label="Mật khẩu quản trị"
                type="password"
                placeholder="Từ 8 đến 50 ký tự"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Input
                id="reg-confirm-password"
                label="Nhập lại mật khẩu"
                type="password"
                placeholder="Nhập lại mật khẩu"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
              {error && <MessageBox tone="error">{error}</MessageBox>}
              <div className="flex gap-3 pt-1">
                <Button variant="secondary" onClick={() => setStep(1)} className="w-32">
                  ← Quay lại
                </Button>
                <Button type="submit" disabled={submitting} className="flex-1">
                  {submitting ? "Đang khởi tạo..." : "Hoàn tất & Vào hệ thống quản trị"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
