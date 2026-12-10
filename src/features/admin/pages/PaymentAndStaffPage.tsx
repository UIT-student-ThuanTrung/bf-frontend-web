import { useState, type FormEvent } from "react";
import {
  assignStaffBranch,
  createStaff,
  deleteStaff,
  saveBranchPaymentConfig,
  verifyBranchPaymentConfig,
  type BranchPaymentConfig,
  type StaffMember,
} from "@/features/auth/api/auth-api";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { ROLE_LABELS, USER_ROLES, type UserRole } from "@/shared/auth/roles";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";

const INITIAL_STAFF: StaffMember[] = [
  {
    staffId: "st-1",
    username: "minh.tn",
    fullName: "Nguyễn Văn Minh",
    roleCode: "CASHIER",
    branchId: "br-q1",
    branchName: "Chi nhánh Quận 1",
    kitchenStation: "—",
    status: "ACTIVE",
  },
  {
    staffId: "st-2",
    username: "lan.pv",
    fullName: "Trần Thị Lan",
    roleCode: "WAITER",
    branchId: "br-q1",
    branchName: "Chi nhánh Quận 1",
    kitchenStation: "—",
    status: "ACTIVE",
  },
  {
    staffId: "st-3",
    username: "hung.bep",
    fullName: "Lê Hoàng Hùng",
    roleCode: "KITCHEN",
    branchId: "br-q1",
    branchName: "Chi nhánh Quận 1",
    kitchenStation: "Bếp Nóng",
    status: "ACTIVE",
  },
  {
    staffId: "st-4",
    username: "trang.bar",
    fullName: "Phạm Thu Trang",
    roleCode: "KITCHEN",
    branchId: "br-q3",
    branchName: "Chi nhánh Quận 3",
    kitchenStation: "Quầy Bar",
    status: "ACTIVE",
  },
];

const BANKS = [
  { bin: "970422", name: "MB Bank (970422)" },
  { bin: "970436", name: "Vietcombank (970436)" },
  { bin: "970407", name: "Techcombank (970407)" },
  { bin: "970415", name: "VietinBank (970415)" },
  { bin: "970418", name: "BIDV (970418)" },
];

/**
 * Figma WEB-03 & CRUD-02 — Cấu hình Thanh toán VietQR (US-38) & Quản lý Nhân sự Chi nhánh (US-02 / QĐ-11).
 */
export function PaymentAndStaffPage() {
  const { branch, branches } = useActiveBranch();

  // US-38 VietQR Payment Config
  const [config, setConfig] = useState<BranchPaymentConfig>({
    branchId: branch.branchId,
    bankBin: "970422",
    bankName: "MB Bank (970422)",
    accountNumber: "0987 654 3210",
    accountHolder: "CONG TY TNHH BF COFFEE",
    vietQrEnabled: true,
    verified: true,
    webhookConnected: true,
  });
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [verifySession, setVerifySession] = useState<{ referenceCode: string; amount: number } | null>(null);

  // US-02 Staff Management
  const [staffs, setStaffs] = useState<StaffMember[]>(INITIAL_STAFF);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newFullName, setNewFullName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("CASHIER");
  const [newBranchId, setNewBranchId] = useState(branch.branchId);
  const [newPin, setNewPin] = useState("");
  const [newStation, setNewStation] = useState("—");

  async function handleSavePaymentConfig(e: FormEvent) {
    e.preventDefault();
    setConfigNotice(null);
    try {
      await saveBranchPaymentConfig(branch.branchId, {
        bankBin: config.bankBin,
        bankName: config.bankName,
        accountNumber: config.accountNumber,
        accountHolder: config.accountHolder,
        vietQrEnabled: config.vietQrEnabled,
      });
      setConfigNotice("Đã lưu cấu hình thanh toán VietQR lên auth-service.");
    } catch {
      setConfigNotice("Đã cập nhật cấu hình VietQR cục bộ (chưa kết nối Gateway).");
    }
  }

  async function handleVerify1000() {
    setConfigNotice(null);
    try {
      const res = await verifyBranchPaymentConfig(branch.branchId);
      setVerifySession({ referenceCode: res.referenceCode, amount: res.amount });
    } catch {
      setVerifySession({ referenceCode: `VERIFY-${branch.branchCode}-1000`, amount: 1000 });
    }
  }

  async function handleAssignBranch(staffId: string, targetBranchId: string) {
    const targetBranch = branches.find((b) => b.branchId === targetBranchId);
    setStaffs((prev) =>
      prev.map((s) =>
        s.staffId === staffId
          ? { ...s, branchId: targetBranchId, branchName: targetBranch?.branchName ?? targetBranchId }
          : s,
      ),
    );
    try {
      await assignStaffBranch(staffId, targetBranchId);
    } catch {
      // Optimistic local state kept when offline
    }
  }

  async function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    if (!newFullName.trim() || !newUsername.trim()) return;
    const targetBranch = branches.find((b) => b.branchId === newBranchId) ?? branch;
    const created: StaffMember = {
      staffId: `st-${Date.now()}`,
      username: newUsername.trim(),
      fullName: newFullName.trim(),
      roleCode: newRole,
      branchId: targetBranch.branchId,
      branchName: targetBranch.branchName,
      kitchenStation: newRole === "KITCHEN" ? newStation : "—",
      status: "ACTIVE",
    };
    setStaffs((prev) => [created, ...prev]);
    setShowCreateModal(false);
    setNewFullName("");
    setNewUsername("");
    setNewPin("");
    try {
      await createStaff({
        username: created.username,
        fullName: created.fullName,
        roleCode: created.roleCode,
        branchId: created.branchId,
        pin: newPin || undefined,
        kitchenStation: created.kitchenStation,
      });
    } catch {
      // Kept locally when gateway offline
    }
  }

  async function handleDeleteStaff(staffId: string) {
    setStaffs((prev) => prev.filter((s) => s.staffId !== staffId));
    try {
      await deleteStaff(staffId);
    } catch {
      // Optimistic delete
    }
  }

  return (
    <div className="space-y-6">
      {/* US-38: VietQR Payment Config */}
      <form
        onSubmit={handleSavePaymentConfig}
        className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">
            Cấu hình Thanh toán VietQR — {branch.branchName} (US-38)
          </h2>
          <Badge status={config.verified ? "success" : "warning"}>
            {config.verified ? "Đã xác minh 1.000đ • Đang bật VietQR" : "Chưa xác minh tài khoản"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[var(--color-bg-canvas,#f8fafc)] border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-md,8px)] p-3.5 space-y-1">
            <label htmlFor="bank-bin" className="text-xs text-slate-500 block">
              Ngân hàng (BIN)
            </label>
            <select
              id="bank-bin"
              value={config.bankBin}
              onChange={(e) => {
                const selected = BANKS.find((b) => b.bin === e.target.value);
                setConfig((prev) => ({
                  ...prev,
                  bankBin: e.target.value,
                  bankName: selected?.name ?? e.target.value,
                }));
              }}
              className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
            >
              {BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-[var(--color-bg-canvas,#f8fafc)] border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-md,8px)] p-3.5 space-y-1">
            <label htmlFor="acc-num" className="text-xs text-slate-500 block">
              Số tài khoản nhận tiền
            </label>
            <input
              id="acc-num"
              value={config.accountNumber}
              onChange={(e) => setConfig((prev) => ({ ...prev, accountNumber: e.target.value }))}
              className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
            />
          </div>

          <div className="bg-[var(--color-bg-canvas,#f8fafc)] border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-md,8px)] p-3.5 space-y-1">
            <label htmlFor="acc-holder" className="text-xs text-slate-500 block">
              Tên chủ tài khoản
            </label>
            <input
              id="acc-holder"
              value={config.accountHolder}
              onChange={(e) => setConfig((prev) => ({ ...prev, accountHolder: e.target.value.toUpperCase() }))}
              className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
            />
          </div>

          <div className="bg-[var(--color-bg-canvas,#f8fafc)] border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-md,8px)] p-3.5 space-y-1">
            <p className="text-xs text-slate-500">Webhook Callback</p>
            <p className="text-sm font-semibold text-emerald-700">
              {config.webhookConnected ? "Đã kết nối Gateway HTTPS" : "Chưa kết nối"}
            </p>
          </div>
        </div>

        {configNotice && <p className="text-xs text-blue-700 bg-blue-50 px-3 py-2 rounded-lg">{configNotice}</p>}
        {verifySession && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
            <span>
              Phiên xác minh tài khoản: chuyển <strong>1.000đ</strong> với nội dung{" "}
              <code className="font-mono font-bold">{verifySession.referenceCode}</code> để kích hoạt VietQR động.
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setConfig((prev) => ({ ...prev, verified: true, vietQrEnabled: true }));
                setVerifySession(null);
              }}
            >
              Xác nhận đã nhận
            </Button>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button type="submit">Lưu cấu hình thanh toán</Button>
          <Button variant="secondary" onClick={() => void handleVerify1000()}>
            Tạo phiên xác minh 1.000đ
          </Button>
        </div>
      </form>

      {/* US-02: Staff & Branch Assignment */}
      <div className="bg-white border border-[var(--color-border-default,#e2e8f0)] rounded-[var(--radius-xl,16px)] shadow-sm p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">
            Quản lý Nhân viên &amp; Phân quyền Chi nhánh / Khu vực Bếp (US-02 / QĐ-11)
          </h2>
          <Button onClick={() => setShowCreateModal(true)}>+ Tạo nhân viên mới</Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--color-bg-subtle,#f1f5f9)] text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3 rounded-l-lg">Họ tên / Tài khoản</th>
                <th className="py-2.5 px-3">Vai trò (RBAC)</th>
                <th className="py-2.5 px-3">Chi nhánh trực thuộc (PUT /staffs/&#123;id&#125;/branch)</th>
                <th className="py-2.5 px-3">Trạm KDS phân công</th>
                <th className="py-2.5 px-3">Trạng thái</th>
                <th className="py-2.5 px-3 rounded-r-lg text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {staffs.map((s) => (
                <tr key={s.staffId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-3 font-semibold text-slate-900">
                    {s.fullName} <span className="font-normal text-slate-500">({s.username})</span>
                  </td>
                  <td className="py-3 px-3">
                    <Badge status="info">{s.roleCode}</Badge>
                  </td>
                  <td className="py-3 px-3">
                    <select
                      aria-label={`Chi nhánh của ${s.fullName}`}
                      value={s.branchId}
                      onChange={(e) => void handleAssignBranch(s.staffId, e.target.value)}
                      className="text-xs font-medium bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-800"
                    >
                      {branches.map((b) => (
                        <option key={b.branchId} value={b.branchId}>
                          {b.branchName}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-3 text-slate-600">{s.kitchenStation ?? "—"}</td>
                  <td className="py-3 px-3">
                    <Badge status={s.status === "ACTIVE" ? "success" : "neutral"}>
                      {s.status === "ACTIVE" ? "Đang hoạt động" : "Tạm khóa"}
                    </Badge>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <Button size="sm" variant="danger" onClick={() => void handleDeleteStaff(s.staffId)}>
                      Xóa
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CRUD-02 Modal: Create Staff */}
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
              label="Tên đăng nhập"
              placeholder="minh.tn"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="st-role" className="block text-sm font-medium text-slate-900">
                  Vai trò (RBAC)
                </label>
                <select
                  id="st-role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                >
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r} — {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="st-branch" className="block text-sm font-medium text-slate-900">
                  Chi nhánh
                </label>
                <select
                  id="st-branch"
                  value={newBranchId}
                  onChange={(e) => setNewBranchId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                >
                  {branches.map((b) => (
                    <option key={b.branchId} value={b.branchId}>
                      {b.branchName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {newRole === "KITCHEN" && (
              <Input
                id="st-station"
                label="Trạm KDS phân công (QĐ-11)"
                placeholder="Bếp Nóng / Quầy Bar"
                value={newStation}
                onChange={(e) => setNewStation(e.target.value)}
              />
            )}
            <Input
              id="st-pin"
              label="Mã PIN POS (4–6 số)"
              type="password"
              placeholder="1234"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowCreateModal(false)}>
                Hủy
              </Button>
              <Button type="submit">Lưu nhân viên</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
