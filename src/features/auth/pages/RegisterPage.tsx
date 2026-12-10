import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { registerOwner } from "@/features/auth/api/auth-api";
import { startSession } from "@/shared/auth/session";
import { ApiError } from "@/shared/api/client";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

export function RegisterPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Owner account
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");

  // Step 2: Store & Branch (US-01)
  const [tenantName, setTenantName] = useState("BF Coffee & Kitchen");
  const [tenantCode, setTenantCode] = useState("bf-coffee-q1");
  const [branchName, setBranchName] = useState("Chi nhánh Quận 1");
  const [branchAddress, setBranchAddress] = useState("120 Nguyễn Huệ, Quận 1, TP.HCM");
  const [serviceModel, setServiceModel] = useState<"DINE_IN_TAKEAWAY" | "TAKEAWAY_ONLY" | "FULL_SERVICE">(
    "DINE_IN_TAKEAWAY",
  );

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleNextStep(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      setError("Vui lòng nhập đầy đủ họ tên, email và mật khẩu (tối thiểu 6 ký tự).");
      return;
    }
    setStep(2);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await registerOwner({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        tenantName: tenantName.trim(),
        tenantCode: tenantCode.trim().toLowerCase(),
        defaultBranchName: branchName.trim(),
        defaultBranchAddress: branchAddress.trim(),
        serviceModel,
      });
      startSession(res.accessToken);
      navigate("/admin/menu", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể khởi tạo gian hàng. Kiểm tra kết nối Gateway.");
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
          <li>• Thiết lập quán &amp; chi nhánh trong 2 phút (US-01)</li>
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
            <Badge status={step === 2 ? "info" : "neutral"}>Bước 2: Thông tin Quán &amp; Chi nhánh</Badge>
          </div>

          {step === 1 ? (
            <form onSubmit={handleNextStep} className="space-y-4">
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
                placeholder="0901 234 567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
              <Input
                id="reg-password"
                label="Mật khẩu"
                type="password"
                placeholder="Tối thiểu 6 ký tự"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              {error && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
              <Button type="submit" className="w-full">
                Tiếp tục sang Bước 2 →
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-xl font-semibold text-slate-900">Khởi tạo cửa hàng đầu tiên</h2>
              <Input
                id="reg-tenant-name"
                label="Tên thương hiệu / Quán"
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                required
              />
              <Input
                id="reg-tenant-code"
                label="Mã cửa hàng (Subdomain / Tenant Code)"
                value={tenantCode}
                onChange={(e) => setTenantCode(e.target.value)}
                hint={`Địa chỉ định danh: ${tenantCode || "ten-quan"}.bfpos.vn`}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  id="reg-branch-name"
                  label="Chi nhánh mặc định"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  required
                />
                <Input
                  id="reg-branch-address"
                  label="Địa chỉ chi nhánh"
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-model" className="block text-sm font-medium text-slate-900">
                  Mô hình phục vụ
                </label>
                <select
                  id="reg-model"
                  value={serviceModel}
                  onChange={(e) =>
                    setServiceModel(e.target.value as "DINE_IN_TAKEAWAY" | "TAKEAWAY_ONLY" | "FULL_SERVICE")
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white rounded-[var(--radius-md,8px)] border border-[var(--color-border-strong,#cbd5e1)] focus:border-[var(--color-bg-primary,#0070f4)] outline-none"
                >
                  <option value="DINE_IN_TAKEAWAY">Ăn tại chỗ (Dine-in) + Mang về (Takeaway)</option>
                  <option value="FULL_SERVICE">Nhà hàng phục vụ tại bàn (Full Service)</option>
                  <option value="TAKEAWAY_ONLY">Cà phê / Trà sữa mang đi (Takeaway)</option>
                </select>
              </div>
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
