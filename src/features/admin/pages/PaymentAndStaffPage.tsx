import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  assignStaffBranch,
  createStaff,
  getBranchPaymentSettings,
  startVietQrVerification,
  unlockStaffLogin,
  updateBranchPaymentSettings,
  type StaffResponse,
  type StaffRole,
  type VietQrVerificationResponse,
} from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { useSession } from "@/shared/auth/useSession";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const BANKS = [
  { bin: "970422", name: "MB Bank (970422)" },
  { bin: "970436", name: "Vietcombank (970436)" },
  { bin: "970407", name: "Techcombank (970407)" },
  { bin: "970415", name: "VietinBank (970415)" },
  { bin: "970418", name: "BIDV (970418)" },
];

const STAFF_ROLES: { value: StaffRole; label: string }[] = [
  { value: "MANAGER", label: "MANAGER — Quản lý" },
  { value: "CASHIER", label: "CASHIER — Thu ngân" },
  { value: "WAITER", label: "WAITER — Phục vụ" },
  { value: "KITCHEN", label: "KITCHEN — Bếp / Bar" },
  { value: "STOREKEEPER", label: "STOREKEEPER — Thủ kho" },
];

/**
 * Figma WEB-03 & CRUD-02 — Cấu hình Thanh toán VietQR (US-38) & Quản lý Nhân viên (US-02), nối trực tiếp auth-service.
 */
export function PaymentAndStaffPage() {
  const session = useSession();
  const { branchId: ctxBranchId } = useActiveBranch();
  const defaultBranchId = ctxBranchId || session?.claims.branchId || "";

  const [activeTab, setActiveTab] = useState<"staff" | "vietqr">("staff");
  const [targetBranchId, setTargetBranchId] = useState(defaultBranchId);
  const [cashEnabled, setCashEnabled] = useState(true);
  const [vietQrEnabled, setVietQrEnabled] = useState(false);
  const [cardEnabled, setCardEnabled] = useState(false);
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [vatRate, setVatRate] = useState("8");
  const [bankBin, setBankBin] = useState("970422");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [configNotice, setConfigNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [verifySession, setVerifySession] = useState<VietQrVerificationResponse | null>(null);

  // Staff created in current session (auth-service StaffController exposes POST /staffs, PUT /{id}/branch, POST /{id}/unlock-login)
  const [staffs, setStaffs] = useState<StaffResponse[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newFullName, setNewFullName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newRole, setNewRole] = useState<StaffRole>("CASHIER");
  const [newPin, setNewPin] = useState("");
  const [newStaffBranchId, setNewStaffBranchId] = useState(defaultBranchId);
  const [staffNotice, setStaffNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const settingsQuery = useQuery({
    queryKey: ["auth", "payment-settings", targetBranchId],
    queryFn: () => getBranchPaymentSettings(targetBranchId),
    enabled: targetBranchId.trim().length >= 32,
    retry: false,
  });

  useEffect(() => {
    const s = settingsQuery.data;
    if (!s) return;
    setCashEnabled(s.cashEnabled);
    setVietQrEnabled(s.vietQrEnabled);
    setCardEnabled(s.cardEnabled);
    setWalletEnabled(s.walletEnabled);
    setVatRate(String(s.vatRate ?? 8));
    if (s.bankBin) setBankBin(s.bankBin);
    setAccountNumber(s.accountNumber ?? "");
    setAccountName(s.accountName ?? "");
  }, [settingsQuery.data]);

  const saveSettingsMut = useMutation({
    mutationFn: () =>
      updateBranchPaymentSettings(targetBranchId.trim(), {
        cashEnabled,
        vietQrEnabled,
        cardEnabled,
        walletEnabled,
        vatRate: Number(vatRate) || 0,
        bankBin: accountNumber.trim() ? bankBin : null,
        accountNumber: accountNumber.trim() || null,
        accountName: accountName.trim() || null,
        webhookSecret: webhookSecret.trim() || undefined,
      }),
    onSuccess: () => {
      setWebhookSecret("");
      setConfigNotice({ type: "ok", text: "Đã lưu cấu hình thanh toán lên auth-service." });
      void settingsQuery.refetch();
    },
    onError: (err) =>
      setConfigNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể lưu cấu hình thanh toán.",
      }),
  });

  const verifyMut = useMutation({
    mutationFn: () => startVietQrVerification(targetBranchId.trim()),
    onSuccess: (res) => {
      setVerifySession(res);
      setConfigNotice({ type: "ok", text: "Đã khởi tạo phiên xác minh VietQR 1.000đ." });
    },
    onError: (err) =>
      setConfigNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể khởi tạo phiên xác minh VietQR.",
      }),
  });

  const createStaffMut = useMutation({
    mutationFn: () =>
      createStaff({
        username: newUsername.trim(),
        pin: newPin.trim(),
        fullName: newFullName.trim(),
        role: newRole,
        branchId: newStaffBranchId.trim() || null,
      }),
    onSuccess: (created) => {
      setStaffs((prev) => [created, ...prev]);
      setShowCreateModal(false);
      setNewFullName("");
      setNewUsername("");
      setNewPin("");
      setStaffNotice({ type: "ok", text: `Đã tạo tài khoản nhân viên "${created.username}" thành công.` });
    },
    onError: (err) =>
      setStaffNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể tạo tài khoản nhân viên.",
      }),
  });

  function handleSavePaymentConfig(e: FormEvent) {
    e.preventDefault();
    setConfigNotice(null);
    if (targetBranchId.trim().length < 32) {
      setConfigNotice({ type: "err", text: "Vui lòng nhập Branch ID (UUID) hợp lệ trước khi lưu." });
      return;
    }
    saveSettingsMut.mutate();
  }

  function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setStaffNotice(null);
    if (!/^\d{4}$/.test(newPin.trim())) {
      setStaffNotice({ type: "err", text: "Mã PIN nhân viên phải đúng 4 chữ số (theo CreateStaffRequest)." });
      return;
    }
    createStaffMut.mutate();
  }

  async function handleAssignBranch(staffId: string) {
    const branchIdInput = window.prompt("Nhập Branch ID (UUID) cần gán cho nhân viên:", targetBranchId);
    if (branchIdInput === null) return;
    try {
      const updated = await assignStaffBranch(staffId, branchIdInput.trim() || undefined);
      setStaffs((prev) => prev.map((s) => (s.userId === staffId ? updated : s)));
      setStaffNotice({ type: "ok", text: `Đã gán chi nhánh cho ${updated.username}.` });
    } catch (err) {
      setStaffNotice({ type: "err", text: err instanceof ApiError ? err.message : "Không thể gán chi nhánh." });
    }
  }

  async function handleUnlockStaff(staffId: string) {
    try {
      await unlockStaffLogin(staffId);
      setStaffNotice({ type: "ok", text: "Đã mở khóa đăng nhập PIN cho nhân viên." });
    } catch (err) {
      setStaffNotice({ type: "err", text: err instanceof ApiError ? err.message : "Không thể mở khóa PIN." });
    }
  }

  const verifiedAt = settingsQuery.data?.vietQrVerifiedAt;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("staff")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === "staff"
              ? "bg-[var(--color-bg-primary,#0070f4)] text-white"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          Tạo &amp; Quản lý Nhân viên (US-02)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("vietqr")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === "vietqr"
              ? "bg-[var(--color-bg-primary,#0070f4)] text-white"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          Cấu hình Thanh toán VietQR (US-38)
        </button>
      </div>

      {/* US-38: VietQR Payment Settings */}
      {activeTab === "vietqr" && (
      <form
        onSubmit={handleSavePaymentConfig}
        className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Cấu hình Thanh toán VietQR theo Chi nhánh (US-38)</h2>
            <p className="text-xs text-slate-500">
              API: <code>GET/PUT /api/v1/auth/branches/&#123;branchId&#125;/payment-settings</code>
            </p>
          </div>
          <Badge status={verifiedAt ? "success" : "warning"}>
            {verifiedAt ? "Đã xác minh VietQR" : "Chưa xác minh VietQR"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Input
            id="pay-branch-id"
            label="Branch ID (UUID)"
            placeholder="UUID chi nhánh..."
            value={targetBranchId}
            onChange={(e) => setTargetBranchId(e.target.value)}
          />
          <div className="space-y-1.5">
            <label htmlFor="bank-bin" className="block text-sm font-medium text-slate-900">
              Ngân hàng (BIN 6 số)
            </label>
            <select
              id="bank-bin"
              value={bankBin}
              onChange={(e) => setBankBin(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white rounded-lg border border-slate-300"
            >
              {BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <Input
            id="acc-num"
            label="Số tài khoản nhận tiền"
            placeholder="09876543210"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
          />
          <Input
            id="acc-holder"
            label="Tên chủ tài khoản"
            placeholder="CONG TY TNHH BF COFFEE"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value.toUpperCase())}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <Input
            id="pay-vat"
            label="Thuế VAT mặc định (%)"
            type="number"
            min={0}
            max={100}
            value={vatRate}
            onChange={(e) => setVatRate(e.target.value)}
          />
          <Input
            id="pay-webhook-secret"
            label="Webhook Secret (để trống nếu giữ nguyên)"
            type="password"
            placeholder={settingsQuery.data?.webhookSecretConfigured ? "Đã cấu hình (nhập mới để đổi)" : "Nhập secret..."}
            value={webhookSecret}
            onChange={(e) => setWebhookSecret(e.target.value)}
          />
          <div className="flex flex-wrap gap-3 text-xs font-medium text-slate-700 pb-2">
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={cashEnabled} onChange={(e) => setCashEnabled(e.target.checked)} /> Tiền mặt
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={vietQrEnabled} onChange={(e) => setVietQrEnabled(e.target.checked)} /> VietQR
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={cardEnabled} onChange={(e) => setCardEnabled(e.target.checked)} /> Thẻ
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={walletEnabled} onChange={(e) => setWalletEnabled(e.target.checked)} /> Ví
            </label>
          </div>
        </div>

        {configNotice && (
          <p
            className={`text-xs px-3 py-2 rounded-lg ${
              configNotice.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
            }`}
          >
            {configNotice.text}
          </p>
        )}

        {verifySession && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            Phiên xác minh VietQR đã tạo:{" "}
            <code className="font-mono font-bold">{verifySession.referenceCode ?? verifySession.verificationId}</code>
            {verifySession.amount ? ` • Số tiền: ${verifySession.amount}đ` : ""}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={saveSettingsMut.isPending}>
            {saveSettingsMut.isPending ? "Đang lưu..." : "Lưu cấu hình thanh toán"}
          </Button>
          <Button
            variant="secondary"
            disabled={verifyMut.isPending || targetBranchId.trim().length < 32}
            onClick={() => verifyMut.mutate()}
          >
            {verifyMut.isPending ? "Đang tạo..." : "Tạo phiên xác minh 1.000đ"}
          </Button>
        </div>
      </form>
      )}

      {/* US-02: Staff Management */}
      {activeTab === "staff" && (
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Quản lý Nhân viên &amp; Gán Chi nhánh (US-02)</h2>
            <p className="text-xs text-slate-500">
              API: <code>POST /api/v1/auth/staffs</code>, <code>PUT /api/v1/auth/staffs/&#123;id&#125;/branch</code>,{" "}
              <code>POST /api/v1/auth/staffs/&#123;id&#125;/unlock-login</code>
            </p>
          </div>
          <Button onClick={() => setShowCreateModal(true)}>+ Tạo nhân viên mới</Button>
        </div>

        {staffNotice && (
          <p
            className={`text-xs px-3 py-2 rounded-lg ${
              staffNotice.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
            }`}
          >
            {staffNotice.text}
          </p>
        )}

        {staffs.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            Chưa có nhân viên nào được tạo trong phiên này. Bấm &ldquo;+ Tạo nhân viên mới&rdquo; để gọi{" "}
            <code>POST /api/v1/auth/staffs</code>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--color-bg-subtle,#f1f5f9)] text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3 rounded-l-lg">Họ tên / Username</th>
                  <th className="py-2.5 px-3">Vai trò</th>
                  <th className="py-2.5 px-3">Branch ID</th>
                  <th className="py-2.5 px-3">Trạng thái</th>
                  <th className="py-2.5 px-3 rounded-r-lg text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {staffs.map((s) => (
                  <tr key={s.userId}>
                    <td className="py-3 px-3 font-semibold text-slate-900">
                      {s.fullName} <span className="font-normal text-slate-500">({s.username})</span>
                    </td>
                    <td className="py-3 px-3">
                      <Badge status="info">{s.roleCode}</Badge>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600">{s.branchId ?? "—"}</td>
                    <td className="py-3 px-3">
                      <Badge status={s.status === "ACTIVE" ? "success" : "neutral"}>{s.status}</Badge>
                    </td>
                    <td className="py-3 px-3 text-right space-x-2">
                      <Button size="sm" variant="secondary" onClick={() => void handleAssignBranch(s.userId)}>
                        Gán chi nhánh
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void handleUnlockStaff(s.userId)}>
                        Mở khóa PIN
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Create Staff Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStaff}
            className="w-full max-w-md bg-white rounded-[var(--radius-xl,16px)] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-semibold text-slate-900">Tạo nhân viên mới (US-02)</h3>
            <Input
              id="st-name"
              label="Họ và tên"
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              required
            />
            <Input
              id="st-user"
              label="Username (3–30 ký tự chữ/số/_)"
              placeholder="minh_tn"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              required
            />
            <div className="space-y-1.5">
              <label htmlFor="st-role" className="block text-sm font-medium text-slate-900">
                Vai trò (StaffRole)
              </label>
              <select
                id="st-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as StaffRole)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <Input
              id="st-pin"
              label="Mã PIN (đúng 4 chữ số)"
              type="password"
              maxLength={4}
              placeholder="1234"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              required
            />
            <Input
              id="st-branch-id"
              label="Branch ID (UUID, tùy chọn)"
              placeholder="Để trống nếu dùng mặc định"
              value={newStaffBranchId}
              onChange={(e) => setNewStaffBranchId(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowCreateModal(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={createStaffMut.isPending}>
                {createStaffMut.isPending ? "Đang tạo..." : "Lưu nhân viên"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
