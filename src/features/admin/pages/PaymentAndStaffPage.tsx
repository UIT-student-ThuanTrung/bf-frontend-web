import { MessageBox } from "@/shared/ui/MessageBox";
import { roleName } from "@/shared/auth/useStaffNames";
import { RoleMatrix } from "./RoleMatrix";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { StaffSessionSettings } from "@/features/auth/StaffSessionSettings";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { ApiError, apiClient, errorMessage } from "@/shared/api/client";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { useSession } from "@/shared/auth/useSession";
import { formatVnd } from "@/shared/lib/format";
import { paymentQrImage } from "@/shared/lib/payment-qr";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { ModalShell } from "@/shared/ui/ModalShell";

const BANKS = [
  { bin: "970422", name: "MB Bank" },
  { bin: "970436", name: "Vietcombank" },
  { bin: "970407", name: "Techcombank" },
  { bin: "970415", name: "VietinBank" },
  { bin: "970418", name: "BIDV" },
  { bin: "970416", name: "ACB" },
  { bin: "970432", name: "VPBank" },
  { bin: "970423", name: "TPBank" },
  { bin: "970403", name: "Sacombank" },
  { bin: "970448", name: "OCB" },
  { bin: "970426", name: "MSB" },
  { bin: "970452", name: "KienlongBank" },
  { bin: "970424", name: "Shinhan Bank" },
];

const STAFF_ROLES: { value: StaffRole; label: string }[] = [
  { value: "MANAGER", label: "Quản lý" },
  { value: "CASHIER", label: "Thu ngân" },
  { value: "WAITER", label: "Phục vụ" },
  { value: "KITCHEN", label: "Bếp / Bar" },
  { value: "STOREKEEPER", label: "Thủ kho" },
];

/**
 * Quản lý Nhân viên & Cấu hình thanh toán.
 */
export function PaymentAndStaffPage({ payment = false }: { payment?: boolean }) {
  const session = useSession();
  if (payment && session?.claims.role !== "OWNER") return <p>Chỉ chủ quán được cấu hình thanh toán.</p>;
  return <StaffOrPayment key={session?.claims.branchId} payment={payment} />;
}

function StaffOrPayment({ payment }: { payment: boolean }) {
  const session = useSession();
  const queryClient = useQueryClient();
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

  const [targetBranchId, setTargetBranchId] = useState(ctxBranchId || session?.claims.branchId || defaultBranchId);
  const [cashEnabled, setCashEnabled] = useState(true);
  const [vietQrEnabled, setVietQrEnabled] = useState(false);
  const [cardEnabled, setCardEnabled] = useState(false);
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [vatRate, setVatRate] = useState("8");
  const [bankBin, setBankBin] = useState("970422");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [configNotice, setConfigNotice] = useState<{ type: "ok" | "info" | "err"; text: string } | null>(null);
  const [verifySession, setVerifySession] = useState<(VietQrVerificationResponse & { imageUrl: string | null }) | null>(null);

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
    enabled: !payment && Boolean(session?.claims.tenantId),
  });
  const staffs = staffsQuery.data ?? [];

  const settingsKey = ["auth", "payment-settings", targetBranchId];
  const settingsQuery = useQuery({
    queryKey: settingsKey,
    queryFn: () => getBranchPaymentSettings(targetBranchId),
    enabled: payment && targetBranchId.trim().length >= 32,
    retry: false,
  });
  const savedSettings = settingsQuery.data;
  const accountSaved = Boolean(savedSettings?.bankBin && savedSettings.bankBin === bankBin &&
    savedSettings.accountNumber && savedSettings.accountNumber === accountNumber.trim() &&
    savedSettings.accountName && savedSettings.accountName === accountName.trim());
  const verifiedAt = accountSaved ? savedSettings?.vietQrVerifiedAt : null;

  useEffect(() => {
    const s = savedSettings;
    if (!s) return;
    setCashEnabled(s.cashEnabled);
    setVietQrEnabled(s.vietQrEnabled);
    setCardEnabled(s.cardEnabled);
    setWalletEnabled(s.walletEnabled);
    setVatRate(String(s.vatRate ?? 8));
    setBankBin(s.bankBin ?? BANKS[0].bin);
    setAccountNumber(s.accountNumber ?? "");
    setAccountName(s.accountName ?? "");
  }, [savedSettings]);

  useEffect(() => {
    if (!verifySession) return;
    const timer = window.setTimeout(() => {
      setVerifySession(null);
      if (!verifiedAt) setConfigNotice({ type: "info", text: "Phiên xác minh đã hết hạn. Tạo phiên mới để tiếp tục." });
    },
      Math.max(0, Date.parse(verifySession.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [verifySession, verifiedAt]);

  const saveSettingsMut = useMutation({
    mutationFn: () =>
      updateBranchPaymentSettings(targetBranchId.trim(), {
        cashEnabled,
        vietQrEnabled: Boolean(verifiedAt) && vietQrEnabled,
        cardEnabled,
        walletEnabled,
        vatRate: Number(vatRate) || 0,
        bankBin: accountNumber.trim() ? bankBin : null,
        accountNumber: accountNumber.trim() || null,
        accountName: accountName.trim() || null,
      }),
    onSuccess: (settings) => {
      if (!accountSaved) setVerifySession(null);
      queryClient.setQueryData(settingsKey, settings);
      setConfigNotice({ type: "ok", text: "Đã lưu cấu hình thanh toán." });
    },
    onError: (err) =>
      setConfigNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể lưu cấu hình thanh toán.",
      }),
  });

  const verifyMut = useMutation({
    mutationFn: async () => {
      const result = await startVietQrVerification(targetBranchId.trim());
      const imageUrl = await paymentQrImage(result.qrCode, 224).catch(() => null);
      return { ...result, imageUrl };
    },
    onSuccess: async (result) => {
      setVerifySession(result);
      if (result.reference.startsWith("T")) await settingsQuery.refetch();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 401) {
        setConfigNotice({
          type: "err",
          text: "Máy chủ từ chối tạo phiên xác minh. Quản trị viên cần kiểm tra kết nối nhận thông báo thanh toán bằng mã QR của chi nhánh.",
        });
        return;
      }
      setConfigNotice({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể khởi tạo phiên xác minh tài khoản.",
      });
    },
  });
  const paymentActionPending = saveSettingsMut.isPending || verifyMut.isPending;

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

  return (
    <div className="space-y-6">
      {!payment && (
        <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Quản lý Nhân viên &amp; Phân quyền</h2>
              <p className="text-xs text-slate-500">Tạo tài khoản đăng nhập ca (Username &amp; PIN 4 số) và phân bổ chi nhánh làm việc</p>
            </div>
            <Button onClick={() => setShowCreateModal(true)}>+ Tạo nhân viên mới</Button>
          </div>

          {session?.claims.branchId &&
            session.claims.branchId === (ctxBranchId || session.claims.branchId) &&
            (session.claims.role === "OWNER" || session.claims.role === "MANAGER") && (
              <div className="grid gap-3 lg:grid-cols-2 items-start">
                <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <summary className="cursor-pointer select-none text-sm font-semibold text-slate-800">
                    Cài đặt phiên làm việc &amp; PIN (Tùy chọn)
                  </summary>
                  <div className="mt-3">
                    <StaffSessionSettings key={session.claims.branchId} unlock={handleUnlockStaff} />
                  </div>
                </details>
                {session.claims.role === "OWNER" && (
                  <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <summary className="cursor-pointer select-none text-sm font-semibold text-slate-800">
                      Ma trận phân quyền vai trò (Tùy chọn)
                    </summary>
                    <div className="mt-3">
                      <RoleMatrix key={session.claims.tenantId} />
                    </div>
                  </details>
                )}
              </div>
            )}
          {staffNotice && <MessageBox tone={staffNotice.type === "ok" ? "success" : staffNotice.type === "info" ? "info" : "error"}>{staffNotice.text}</MessageBox>}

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
            <div className="max-h-[58vh] overflow-auto rounded-lg border border-slate-100">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10">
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
                        <Badge status="info">{roleName(s.roleCode)}</Badge>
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
                          <Badge status={s.status === "ACTIVE" ? "success" : "neutral"}>{s.status === "ACTIVE" ? "Đang hoạt động" : s.status === "LOCKED" ? "Đã khóa" : "Ngừng hoạt động"}</Badge>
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
                        {session?.claims.role === "OWNER" && (s.status === "ACTIVE" || s.status === "LOCKED") &&
                          <StaffControl key={s.userId + s.status} id={s.userId} name={s.fullName}
                            locked={s.status === "LOCKED"} manager={s.roleCode === "MANAGER"}
                            reload={() => void staffsQuery.refetch()} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {payment && settingsQuery.isPending && <p role="status">Đang tải cấu hình thanh toán…</p>}
      {payment && settingsQuery.isError && <MessageBox tone="error">Không tải được cấu hình thanh toán. <button type="button" onClick={() => void settingsQuery.refetch()}>Thử lại</button></MessageBox>}
      {payment && (
        <div className="grid items-start gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSavePaymentConfig}
          className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4 lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Cấu hình thanh toán</h2>
              <p className="text-xs text-slate-500">Nhận tiền bằng mã QR (VietQR) · Chọn chi nhánh, lưu tài khoản ngân hàng rồi xác minh trước khi bật.</p>
            </div>
            <Badge status={verifiedAt ? "success" : "warning"}>
              {verifiedAt ? "Đã xác minh tài khoản" : "Chưa xác minh tài khoản"}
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
                disabled={paymentActionPending}
                onChange={(e) => {
                  setTargetBranchId(e.target.value);
                  setAccountName("");
                  setAccountNumber("");
                  setVietQrEnabled(false);
                  setConfigNotice(null);
                  setVerifySession(null);
                }}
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
                Ngân hàng nhận tiền
              </label>
              <select
                id="bank-bin"
                value={bankBin}
                disabled={paymentActionPending}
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
              disabled={paymentActionPending}
              onChange={(e) => setAccountNumber(e.target.value)}
            />
            <Input
              id="acc-holder"
              label="Tên chủ tài khoản"
              placeholder="CONG TY TNHH BF COFFEE"
              value={accountName}
              disabled={paymentActionPending}
              onChange={(e) => setAccountName(e.target.value.toUpperCase())}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <Input
              id="pay-vat"
              label="Thuế VAT mặc định (%)"
              type="number"
              min={0}
              max={100}
              value={vatRate}
              onChange={(e) => setVatRate(e.target.value)}
            />
            <div className="flex flex-wrap gap-3 text-xs font-medium text-slate-700 pb-2">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={cashEnabled} onChange={(e) => setCashEnabled(e.target.checked)} /> Tiền mặt
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={Boolean(verifiedAt) && vietQrEnabled} disabled={!verifiedAt || paymentActionPending}
                  onChange={(e) => setVietQrEnabled(e.target.checked)} /> Nhận tiền bằng mã QR
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={cardEnabled} onChange={(e) => setCardEnabled(e.target.checked)} /> Thẻ
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={walletEnabled} onChange={(e) => setWalletEnabled(e.target.checked)} /> Ví
              </label>
            </div>
          </div>

          {configNotice && <MessageBox tone={configNotice.type === "ok" ? "success" : configNotice.type === "info" ? "info" : "error"}>{configNotice.text}</MessageBox>}

          {!accountSaved && <p className="text-sm text-slate-600">Lưu thông tin tài khoản nhận tiền trước khi tạo phiên xác minh.</p>}
          {accountSaved && !verifiedAt && !verifySession && (
            <p className="text-sm text-slate-600">Tạo phiên xác minh để mở tùy chọn bật nhận tiền bằng mã QR.</p>
          )}
          {accountSaved && !verifiedAt && verifySession && (
            <section className="grid gap-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm sm:grid-cols-[auto_minmax(0,1fr)]" aria-label="Phiên xác minh tài khoản">
              {verifySession.imageUrl && <img src={verifySession.imageUrl} width={224} height={224}
                className="max-w-full rounded-lg border border-blue-100 bg-white" referrerPolicy="no-referrer" alt="Mã QR xác minh tài khoản" />}
              <div className="min-w-0 space-y-3">
              <Badge status="warning">Chờ nhận tiền</Badge>
              <h3 className="text-lg font-semibold tabular-nums">Chuyển thử {formatVnd(verifySession.amount)}</h3>
              <p>Nội dung chuyển khoản{" "}
                <code className="break-all rounded bg-white px-1.5 py-0.5">{verifySession.reference.startsWith("T") ? `SEVQR ${verifySession.reference}` : verifySession.reference}</code>
              </p>
              <p className="text-xs text-slate-600">Hết hạn lúc {new Date(verifySession.expiresAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" })} (giờ Việt Nam)</p>
              <Button aria-label="Kiểm tra tiền đã vào tài khoản" aria-busy={settingsQuery.isFetching} disabled={paymentActionPending || settingsQuery.isFetching} onClick={async () => {
                const result = await settingsQuery.refetch();
                setConfigNotice(result.isError
                  ? { type: "err", text: "Không đọc được trạng thái xác minh. Vui lòng thử lại." }
                  : result.data?.vietQrVerifiedAt
                    ? { type: "ok", text: "Đã xác minh. Bạn có thể bật nhận tiền bằng mã QR và lưu cấu hình." }
                    : { type: "info", text: "Chưa nhận được thông báo tiền vào cho phiên xác minh." });
              }}>{settingsQuery.isFetching ? "Đang kiểm tra giao dịch…" : "Kiểm tra tiền đã vào tài khoản"}</Button>
              </div>
            </section>
          )}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant={accountSaved && !verifiedAt ? "secondary" : "primary"} disabled={paymentActionPending || !savedSettings}>
              {saveSettingsMut.isPending ? "Đang lưu..." : "Lưu cấu hình thanh toán"}
            </Button>
            <Button
              variant={accountSaved && !verifiedAt && !verifySession ? "primary" : "secondary"}
              disabled={paymentActionPending || !accountSaved || (!verifiedAt && Boolean(verifySession))}
              onClick={() => {
                setConfigNotice(null);
                verifyMut.mutate();
              }}
            >
              {verifyMut.isPending ? "Đang tạo..." : "Tạo phiên xác minh"}
            </Button>
          </div>
        </form>
        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 lg:col-span-4">
          <div>
            <h3 className="m-0 text-sm font-bold text-slate-900">Quy trình kích hoạt VietQR (3 bước)</h3>
            <p className="mt-1 mb-0 text-xs text-slate-500">Hoàn thành theo đúng thứ tự để mở khóa nhận tiền QR trên POS.</p>
          </div>
          <ol className="space-y-3 text-xs">
            <li className={`rounded-xl border p-3 ${accountSaved ? "border-emerald-200 bg-emerald-50/70" : "border-blue-200 bg-blue-50/60"}`}>
              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                <span>1. Lưu tài khoản thụ hưởng</span>
                <span className={accountSaved ? "text-emerald-700" : "text-blue-700"}>{accountSaved ? "Hoàn tất" : "Bước hiện tại"}</span>
              </div>
              <p className="mt-1 mb-0 text-slate-600">Chọn ngân hàng, số tài khoản, tên chủ tài khoản rồi bấm Lưu cấu hình.</p>
            </li>
            <li className={`rounded-xl border p-3 ${verifiedAt ? "border-emerald-200 bg-emerald-50/70" : accountSaved ? "border-blue-200 bg-blue-50/60" : "border-slate-200 bg-slate-50"}`}>
              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                <span>2. Xác minh nhận tiền</span>
                <span className={verifiedAt ? "text-emerald-700" : accountSaved ? "text-blue-700" : "text-slate-500"}>{verifiedAt ? "Hoàn tất" : accountSaved ? "Sẵn sàng" : "Chưa mở khóa"}</span>
              </div>
              <p className="mt-1 mb-0 text-slate-600">Bấm Tạo phiên xác minh và chuyển khoản đúng số tiền/nội dung để hệ thống đối soát.</p>
            </li>
            <li className={`rounded-xl border p-3 ${verifiedAt && vietQrEnabled ? "border-emerald-200 bg-emerald-50/70" : verifiedAt ? "border-blue-200 bg-blue-50/60" : "border-slate-200 bg-slate-50"}`}>
              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                <span>3. Bật VietQR trên POS</span>
                <span className={verifiedAt && vietQrEnabled ? "text-emerald-700" : verifiedAt ? "text-blue-700" : "text-slate-500"}>{verifiedAt && vietQrEnabled ? "Đang bật" : verifiedAt ? "Sẵn sàng" : "Chưa mở khóa"}</span>
              </div>
              <p className="mt-1 mb-0 text-slate-600">Tích chọn &ldquo;Nhận tiền bằng mã QR&rdquo; và lưu lại sau khi Bước 2 xác minh thành công.</p>
            </li>
          </ol>
        </aside>
        </div>
      )}

      {/* Create Staff Modal */}
      {showCreateModal && (
        <ModalShell
          title="Tạo tài khoản nhân viên mới"
          size="md"
          busy={createStaffMut.isPending}
          onClose={() => {
            setStaffFieldErrors({});
            setShowCreateModal(false);
          }}
        >
          <form onSubmit={handleCreateStaff} noValidate className="space-y-4">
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
        </ModalShell>
      )}
    </div>
  );
}

function StaffControl({ id, name, locked, manager, reload }: {
  id: string; name: string; locked: boolean; manager: boolean; reload: () => void;
}) {
  const [action, setAction] = useState<"LOCK" | "RESTORE" | "RESET_PIN" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const reset = action === "RESET_PIN";
  const close = () => {
    if (busy) return;
    setAction(null);
    setMessage("");
  };
  const modalTitle = reset
    ? "Cấp PIN tạm cho nhân viên"
    : locked
      ? "Mở lại tài khoản nhân viên"
      : "Khóa tài khoản nhân viên";

  return (
    <div className="mt-2 flex flex-wrap justify-end gap-2">
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          setMessage("");
          setAction(locked ? "RESTORE" : "LOCK");
        }}
      >
        {locked ? "Mở lại tài khoản" : "Khóa tài khoản"}
      </Button>
      {!locked && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setMessage("");
            setAction("RESET_PIN");
          }}
        >
          Cấp PIN tạm
        </Button>
      )}
      {message && !action && (
        <p role="status" className="w-full text-right text-xs font-medium text-blue-700">
          {message}
        </p>
      )}

      {action && (
        <ModalShell title={modalTitle} subtitle={name} size="sm" danger={action === "LOCK"} busy={busy} onClose={close}>
          <form
            className="space-y-4 text-left"
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              setBusy(true);
              setMessage("");
              const temporaryPin = reset ? String(new FormData(event.currentTarget).get("temporaryPin")) : undefined;
              try {
                await apiClient("/api/v1/auth/staffs/" + id + "/control", {
                  method: "POST",
                  body: { action, temporaryPin },
                });
                setMessage(reset ? "Đã cấp PIN tạm. Nhân viên phải đổi PIN khi đăng nhập." : "Đã cập nhật tài khoản.");
                setAction(null);
                reload();
              } catch (err) {
                setMessage(errorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            {reset ? (
              <label className="grid gap-1.5 text-sm font-medium text-slate-800">
                <span>PIN tạm ({manager ? 6 : 4} chữ số)</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  inputMode="numeric"
                  name="temporaryPin"
                  pattern={manager ? "[0-9]{6}" : "[0-9]{4}"}
                  maxLength={manager ? 6 : 4}
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-base tracking-widest focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </label>
            ) : (
              <div className="space-y-2 text-sm text-slate-700">
                <p className="m-0 font-medium text-slate-900">
                  {locked ? "Cho phép nhân viên đăng nhập lại?" : "Khóa tài khoản này?"}
                </p>
                {!locked && (
                  <p className="m-0 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Các phiên đang hoạt động sẽ kết thúc.
                  </p>
                )}
              </div>
            )}
            {message && (
              <p role="status" className="m-0 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {message}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button size="sm" type="button" variant="secondary" disabled={busy} onClick={close}>
                Hủy
              </Button>
              <Button size="sm" type="submit" variant={action === "LOCK" ? "danger" : "primary"} disabled={busy}>
                Xác nhận
              </Button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
