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
      setError(formatApiError(err, "Không thể đăng ký tài khoản ở Bước 1. Kiểm tra API Gateway (https://localhost:28080)."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStep2Submit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!registeredUserId || !registrationProof) {
      setError("Thiếu phiên xác thực Bước 1 (X-Registration-Proof). Vui lòng quay lại Bước 1.");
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
      setError(formatApiError(err, "Không thể khởi tạo gian hàng. Kiểm tra API Gateway (https://localhost:28080)."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col lg:flex-row">
      {/* Left Brand Panel — Figma AUTH-01 */}
      <div className="bg-[var(--color-bg-primary,#0070f4)] lg:w-[540px] shrink-0 px-10 lg:px-16 py-12 lg:py-20 flex flex-col justify-center gap-6 text-white">
        <div className="w-fit">
          <Badge status="neutral">BF F&amp;B Cloud Platform</Badge>
        </div>
        <h1 className="text-3xl font-bold leading-snug">
          Quản lý quán F&amp;B toàn diện
          <br />
          từ POS, Bếp KDS đến Kho &amp; VietQR
        </h1>
        <ul className="space-y-2 text-sm text-blue-50">
          <li>• Thiết lập tài khoản &amp; quán trong 2 bước (US-01)</li>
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
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-[520px] bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-[0_12px_32px_-4px_rgba(15,23,41,0.12)] p-8 space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge status={step === 2 ? "success" : "info"}>
              Bước 1: Tài khoản Chủ quán {step === 2 ? "✓" : ""}
            </Badge>
            <Badge status={step === 2 ? "info" : "neutral"}>Bước 2: Khởi tạo Cửa hàng</Badge>
          </div>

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
              {error && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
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
              {error && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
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
