import { MessageBox } from "@/shared/ui/MessageBox";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { createStore, loginOwner, registerAccount } from "@/features/auth/api/auth-api";
import { startSession } from "@/shared/auth/session";
import { ApiError } from "@/shared/api/client";
import { ArrowLeft, ArrowRight, Check, Hash, Lock, Mail, Phone, Store, User } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { AuthInput, AuthLayout } from "@/shared/ui/public-entry/PublicEntry";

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
    <AuthLayout step={step}>
      <h1>{step === 1 ? "Đăng ký cửa hàng" : "Thiết lập cửa hàng"}</h1>
      <p>{step === 1 ? "Nhập thông tin của chủ quán để bắt đầu." : "Chọn mã cửa hàng và tạo mật khẩu đăng nhập."}</p>
      <ol className="entry-steps" aria-label="Tiến trình đăng ký">
        <li aria-current={step === 1 ? "step" : undefined} className="text-indigo-700">
          <span className={step === 2 ? "bg-emerald-50 text-emerald-700" : "bg-indigo-600 text-white"}>
            {step === 2 ? <Check size={16} /> : "1"}
          </span>Chủ quán
        </li>
        <li aria-current={step === 2 ? "step" : undefined} className={step === 2 ? "text-indigo-700" : "text-slate-600"}>
          <span className={step === 2 ? "bg-indigo-600 text-white" : "bg-slate-100"}>2</span>Cửa hàng
        </li>
      </ol>
      {step === 1 ? (
        <form key="owner" onSubmit={handleStep1Submit} className="space-y-4">
          <AuthInput icon={User} id="reg-fullname" label="Họ và tên" placeholder="Nguyễn Minh An" autoComplete="name"
            value={fullName} onChange={e => setFullName(e.target.value)} required />
          <AuthInput icon={Mail} id="reg-email" label="Email đăng nhập" type="email" placeholder="an@example.com" autoComplete="email"
            value={email} onChange={e => setEmail(e.target.value)} required />
          <AuthInput icon={Phone} id="reg-phone" label="Số điện thoại" type="tel" placeholder="0901234567" autoComplete="tel"
            value={phone} onChange={e => setPhone(e.target.value)} required />
          {error && <MessageBox tone="error">{error}</MessageBox>}
          <Button type="submit" disabled={submitting} className="entry-cta w-full">
            {submitting ? "Đang tạo tài khoản..." : "Tiếp tục"} <ArrowRight size={18} />
          </Button>
          <p className="text-center text-slate-600">Đã có tài khoản? <Link to="/login" className="entry-link">Đăng nhập</Link></p>
        </form>
      ) : (
        <form key="store" onSubmit={handleStep2Submit} className="space-y-4">
          <AuthInput icon={Store} id="reg-store-name" label="Tên cửa hàng" placeholder="Mộc Coffee" autoComplete="organization"
            value={storeName} onChange={e => setStoreName(e.target.value)} required />
          <AuthInput icon={Hash} id="reg-tenant-code" label="Mã cửa hàng" placeholder="moc-coffee"
            hint="4–30 ký tự, gồm chữ thường a–z, số và dấu gạch ngang."
            value={tenantCode} onChange={e => setTenantCode(e.target.value)} required />
          <AuthInput icon={Lock} id="reg-password" label="Mật khẩu quản trị" type="password" autoComplete="new-password"
            placeholder="Từ 8 đến 50 ký tự" value={password} onChange={e => setPassword(e.target.value)} required />
          <AuthInput icon={Lock} id="reg-confirm-password" label="Xác nhận mật khẩu" type="password" autoComplete="new-password"
            placeholder="Nhập lại mật khẩu" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
          {error && <MessageBox tone="error">{error}</MessageBox>}
          <div className="flex items-center gap-3 pt-1">
            <button type="button" disabled={submitting} onClick={() => { setError(null); setStep(1); }}
              className="entry-link flex items-center gap-1"><ArrowLeft size={16} /> Quay lại</button>
            <Button type="submit" disabled={submitting} className="entry-cta flex-1">
              {submitting ? "Đang khởi tạo..." : "Tạo cửa hàng"} <ArrowRight size={18} />
            </Button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
