import { RoleMatrix } from "./RoleMatrix";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { StaffSessionSettings } from "@/features/auth/StaffSessionSettings";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  assignStaffBranch,
  createStaff,
  getBranchPaymentSettings,
  listStaffs,
  startVietQrVerification,
  unlockStaffLogin,
  updateBranchPaymentSettings,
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
  { value: "MANAGER", label: "Quản lý (MANAGER)" },
  { value: "CASHIER", label: "Thu ngân (CASHIER)" },
  { value: "WAITER", label: "Phục vụ (WAITER)" },
  { value: "KITCHEN", label: "Bếp / Bar (KITCHEN)" },
  { value: "STOREKEEPER", label: "Thủ kho (STOREKEEPER)" },
];

/**
 * Quản lý Nhân viên & Cấu hình Thanh toán VietQR theo Chi nhánh.
 */
export function PaymentAndStaffPage() {
  const session = useSession();
  const { branchId: ctxBranchId, branches: ctxBranches } = useActiveBranch();

  // Tạo danh sách chi nhánh hiển thị bằng TÊN (ẩn UUID khỏi người dùng)
  const branchOptions = useMemo(() => {
    if (ctxBranches.length > 0) {
      return ctxBranches.map((b) => ({ id: b.branchId, name: b.branchName }));
    }
    const fallbackId = ctxBranchId || session?.claims.branchId || "";
    if (!fallbackId) return [];
    const storeName = session?.profile?.tenantName;
    return [{ id: fallbackId, name: storeName ? `${storeName} — Chi nhánh chính` : "Chi nhánh mặc định" }];
  }, [ctxBranches, ctxBranchId, session?.claims.branchId, session?.profile?.tenantName]);

  const defaultBranchId = branchOptions[0]?.id ?? "";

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

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newFullName, setNewFullName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newRole, setNewRole] = useState<StaffRole>("CASHIER");
  const [newPin, setNewPin] = useState("");
  const [newStaffBranchId, setNewStaffBranchId] = useState(defaultBranchId);
  const [staffFieldErrors, setStaffFieldErrors] = useState<{ fullName?: string; username?: string; pin?: string }>({});
  const [unlockingStaffId, setUnlockingStaffId] = useState<string | null>(null);
  const [staffNotice, setStaffNotice] = useState<{ type: "ok" | "info" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!targetBranchId && defaultBranchId) setTargetBranchId(defaultBranchId);
    if (!newStaffBranchId && defaultBranchId) setNewStaffBranchId(defaultBranchId);
  }, [defaultBranchId, targetBranchId, newStaffBranchId]);

  const staffsQuery = useQuery({
    queryKey: ["auth", "staffs", session?.claims.tenantId],
    queryFn: ({ signal }) => listStaffs(signal),
    enabled: Boolean(session?.claims.tenantId),
  });
  const staffs = staffsQuery.data ?? [];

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
      setConfigNotice({ type: "ok", text: "Đã lưu cấu hình thanh toán thành công." });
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
    onError: (err) => {
      if (err instanceof ApiError && err.status === 401) {
        setConfigNotice({
          type: "err",
          text: "Chưa thể tạo phiên xác minh VietQR: chi nhánh này chưa được cấp cấu hình kết nối VietQR callback trên máy chủ (hoặc chưa lưu thông tin ngân hàng & Mã bảo mật Webhook).",
        });
        return;
      }
      setConfigNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể khởi tạo phiên xác minh VietQR.",
      });
    },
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
      void staffsQuery.refetch();
      setShowCreateModal(false);
      setNewFullName("");
      setNewUsername("");
      setNewPin("");
      setStaffNotice({ type: "ok", text: `Đã tạo tài khoản nhân viên "${created.fullName}" thành công.` });
    },
    onError: (err) =>
      setStaffNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể tạo tài khoản nhân viên.",
      }),
  });

  function resolveBranchName(branchId?: string | null): string {
    if (!branchId) return "Chưa gán chi nhánh";
    return branchOptions.find((b) => b.id === branchId)?.name ?? "Chi nhánh mặc định";
  }

  function handleSavePaymentConfig(e: FormEvent) {
    e.preventDefault();
    setConfigNotice(null);
    if (!targetBranchId) {
      setConfigNotice({ type: "err", text: "Chưa xác định được chi nhánh để lưu cấu hình thanh toán." });
      return;
    }
    saveSettingsMut.mutate();
  }

  function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setStaffNotice(null);
    const errors: { fullName?: string; username?: string; pin?: string } = {};
    if (!newFullName.trim()) {
      errors.fullName = "Vui lòng nhập họ và tên nhân viên.";
    }
    const trimmedUser = newUsername.trim();
    if (!trimmedUser) {
      errors.username = "Vui lòng nhập tên đăng nhập.";
    } else if (!/^[A-Za-z0-9_]{3,30}$/.test(trimmedUser)) {
      errors.username = "Tên đăng nhập phải gồm 3–30 ký tự chữ, số hoặc dấu gạch dưới (_).";
    }
    if (!/^\d{4}$/.test(newPin.trim())) {
      errors.pin = "Mã PIN nhân viên phải gồm đúng 4 chữ số.";
    }
    if (Object.keys(errors).length > 0) {
      setStaffFieldErrors(errors);
      return;
    }
    setStaffFieldErrors({});
    createStaffMut.mutate();
  }

  async function handleAssignBranchChange(staffId: string, branchId: string) {
    try {
      const updated = await assignStaffBranch(staffId, branchId || undefined);
      void staffsQuery.refetch();
      setStaffNotice({ type: "ok", text: `Đã cập nhật chi nhánh cho nhân viên "${updated.fullName}".` });
    } catch (err) {
      setStaffNotice({ type: "err", text: err instanceof ApiError ? err.message : "Không thể cập nhật chi nhánh." });
    }
  }

  function formatLockUntil(iso?: string | null): string {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  }

  async function handleUnlockStaff(staffId: string) {
    setUnlockingStaffId(staffId);
    try {
      const result = await unlockStaffLogin(staffId);
      await staffsQuery.refetch();
      const target = staffs.find((s) => s.userId === staffId);
      const label = target ? `"${target.fullName}" (${target.username})` : "nhân viên";
      if (result?.wasLocked) {
        setStaffNotice({ type: "ok", text: `Đã mở khóa đăng nhập PIN cho ${label}.` });
      } else {
        setStaffNotice({
          type: "info",
          text: `Tài khoản ${label} hiện không bị khóa PIN (đã đặt lại bộ đếm sai PIN về 0).`,
        });
      }
    } catch (err) {
      setStaffNotice({ type: "err", text: err instanceof ApiError ? err.message : "Không thể mở khóa PIN." });
    } finally {
      setUnlockingStaffId(null);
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
          Tạo &amp; Quản lý Nhân viên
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
          Cấu hình Thanh toán VietQR
        </button>
      </div>

      {/* Tab 1: Staff Management */}
      {activeTab === "staff" && (
        <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Quản lý Nhân viên &amp; Phân quyền</h2>
              <p className="text-xs text-slate-500">Tạo tài khoản đăng nhập ca (Username &amp; PIN 4 số) và phân bổ chi nhánh làm việc</p>
            </div>
            <Button onClick={() => setShowCreateModal(true)}>+ Tạo nhân viên mới</Button>
          </div>

          {(session?.claims.role === "OWNER" || session?.claims.role === "MANAGER") &&
            session.claims.branchId && session.claims.branchId === (ctxBranchId || session.claims.branchId) &&
            <StaffSessionSettings key={session.claims.branchId} unlock={handleUnlockStaff} />}
          {session?.claims.role === "OWNER" && session.claims.branchId &&
            session.claims.branchId === (ctxBranchId || session.claims.branchId) &&
            <RoleMatrix key={session.claims.tenantId} />}
          {staffNotice && (
            <p
              className={`text-xs px-3 py-2 rounded-lg ${
                staffNotice.type === "ok"
                  ? "bg-emerald-50 text-emerald-700"
                  : staffNotice.type === "info"
                    ? "bg-amber-50 text-amber-800"
                    : "bg-red-50 text-red-600"
              }`}
            >
              {staffNotice.text}
            </p>
          )}

          {staffsQuery.isLoading ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              Đang tải danh sách nhân viên…
            </div>
          ) : staffsQuery.isError ? (
            <div className="py-6 px-4 text-center border border-red-200 bg-red-50 rounded-xl text-xs text-red-600 space-y-2">
              <p>{staffsQuery.error instanceof ApiError ? staffsQuery.error.message : "Không thể tải danh sách nhân viên."}</p>
              <Button size="sm" variant="secondary" onClick={() => void staffsQuery.refetch()}>
                Thử lại
              </Button>
            </div>
          ) : staffs.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              Chưa có nhân viên nào trong gian hàng. Bấm &ldquo;+ Tạo nhân viên mới&rdquo; để thêm nhân viên cho quán.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--color-bg-subtle,#f1f5f9)] text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 rounded-l-lg">Họ tên / Tài khoản</th>
                    <th className="py-2.5 px-3">Vai trò</th>
                    <th className="py-2.5 px-3">Chi nhánh làm việc</th>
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
                      <td className="py-3 px-3">
                        {branchOptions.length > 0 ? (
                          <select
                            aria-label={`Chi nhánh của ${s.fullName}`}
                            value={s.branchId ?? defaultBranchId}
                            onChange={(e) => void handleAssignBranchChange(s.userId, e.target.value)}
                            className="text-xs font-medium bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800"
                          >
                            {branchOptions.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-slate-600">{resolveBranchName(s.branchId)}</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge status={s.status === "ACTIVE" ? "success" : "neutral"}>{s.status}</Badge>
                          {s.pinLocked ? (
                            <Badge status="warning">
                              Đang khóa PIN{s.pinLockedUntil ? ` (đến ${formatLockUntil(s.pinLockedUntil)})` : ""}
                            </Badge>
                          ) : (
                            <Badge status="neutral">PIN bình thường</Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <Button
                          size="sm"
                          variant={s.pinLocked ? "primary" : "ghost"}
                          disabled={!s.pinLocked || unlockingStaffId === s.userId}
                          title={s.pinLocked ? "Gỡ khóa đăng nhập PIN ngay lập tức" : "Tài khoản hiện không bị khóa PIN"}
                          onClick={() => void handleUnlockStaff(s.userId)}
                        >
                          {unlockingStaffId === s.userId
                            ? "Đang mở khóa..."
                            : s.pinLocked
                              ? "Mở khóa PIN"
                              : "PIN không bị khóa"}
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

      {/* Tab 2: VietQR Payment Settings */}
      {activeTab === "vietqr" && (
        <form
          onSubmit={handleSavePaymentConfig}
          className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Cấu hình Thanh toán VietQR theo Chi nhánh</h2>
              <p className="text-xs text-slate-500">Thiết lập tài khoản ngân hàng nhận tiền chuyển khoản động tại quầy thu ngân</p>
            </div>
            <Badge status={verifiedAt ? "success" : "warning"}>
              {verifiedAt ? "Đã xác minh VietQR" : "Chưa xác minh VietQR"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pay-branch" className="block text-sm font-medium text-slate-900">
                Chi nhánh áp dụng
              </label>
              <select
                id="pay-branch"
                value={targetBranchId}
                onChange={(e) => setTargetBranchId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white rounded-lg border border-slate-300"
              >
                {branchOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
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
              label="Mã bảo mật Webhook (tùy chọn)"
              type="password"
              placeholder={settingsQuery.data?.webhookSecretConfigured ? "Đã cấu hình (nhập mới để đổi)" : "Nhập mã bảo mật..."}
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
              Mã phiên xác minh VietQR:{" "}
              <code className="font-mono font-bold">{verifySession.referenceCode ?? verifySession.verificationId}</code>
              {verifySession.amount ? ` • Số tiền chuyển thử: ${verifySession.amount}đ` : ""}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={saveSettingsMut.isPending}>
              {saveSettingsMut.isPending ? "Đang lưu..." : "Lưu cấu hình thanh toán"}
            </Button>
            <Button
              variant="secondary"
              disabled={verifyMut.isPending || !targetBranchId}
              onClick={() => verifyMut.mutate()}
            >
              {verifyMut.isPending ? "Đang tạo..." : "Tạo phiên xác minh 1.000đ"}
            </Button>
          </div>
        </form>
      )}

      {/* Create Staff Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStaff}
            noValidate
            className="w-full max-w-md bg-white rounded-[var(--radius-xl,16px)] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-semibold text-slate-900">Tạo tài khoản nhân viên mới</h3>
            <Input
              id="st-name"
              label="Họ và tên nhân viên"
              placeholder="Nguyễn Văn Minh"
              value={newFullName}
              error={staffFieldErrors.fullName}
              onChange={(e) => {
                setNewFullName(e.target.value);
                if (staffFieldErrors.fullName) setStaffFieldErrors((prev) => ({ ...prev, fullName: undefined }));
              }}
              required
            />
            <Input
              id="st-user"
              label="Tên đăng nhập (3–30 ký tự chữ, số hoặc _)"
              placeholder="minh_tn"
              value={newUsername}
              error={staffFieldErrors.username}
              onChange={(e) => {
                setNewUsername(e.target.value);
                if (staffFieldErrors.username) setStaffFieldErrors((prev) => ({ ...prev, username: undefined }));
              }}
              required
            />
            <div className="space-y-1.5">
              <label htmlFor="st-role" className="block text-sm font-medium text-slate-900">
                Vai trò làm việc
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
              label="Mã PIN đăng nhập ca (đúng 4 chữ số)"
              type="password"
              maxLength={4}
              placeholder="1234"
              value={newPin}
              error={staffFieldErrors.pin}
              onChange={(e) => {
                setNewPin(e.target.value.replace(/\D/g, ""));
                if (staffFieldErrors.pin) setStaffFieldErrors((prev) => ({ ...prev, pin: undefined }));
              }}
              required
            />
            {branchOptions.length > 0 && (
              <div className="space-y-1.5">
                <label htmlFor="st-branch" className="block text-sm font-medium text-slate-900">
                  Chi nhánh làm việc
                </label>
                <select
                  id="st-branch"
                  value={newStaffBranchId}
                  onChange={(e) => setNewStaffBranchId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {branchOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setStaffFieldErrors({});
                  setShowCreateModal(false);
                }}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={createStaffMut.isPending}>
                {createStaffMut.isPending ? "Đang tạo..." : "Tạo nhân viên"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
