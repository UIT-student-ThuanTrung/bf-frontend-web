import { NavLink, Outlet } from "react-router";
import { LogOut, UserCircle2 } from "lucide-react";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { selectBranch } from "@/features/inventory/api/branch-api";
import { useAction } from "@/shared/lib/use-action";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { cn } from "@/shared/lib/utils";

const NAV_ITEMS = [
  { to: "/admin/dashboard", label: "Tổng quan" },
  { to: "/admin/menu", label: "Thực đơn" },
  { to: "/admin/tables", label: "Sơ đồ bàn" },
  { to: "/admin/printers", label: "Máy in" },
  { to: "/admin/kitchen-stations", label: "Trạm KDS" },
  { to: "/admin/employees", label: "Nhân viên & VietQR" },
  { to: "/admin/orders", label: "Đơn hàng" },
  { to: "/admin/vietqr-reconciliation", label: "Đối soát VietQR" },
  { to: "/admin/ai-ocr", label: "AI Bill OCR" },
  { to: "/admin/recipes", label: "Định lượng" },
  { to: "/admin/ingredients", label: "Nguyên liệu" },
  { to: "/admin/stock", label: "Tồn kho" },
  { to: "/warehouse", label: "App Kho" },
  { to: "/pos/shift", label: "Ca làm việc" },
  { to: "/admin/sales", label: "Doanh thu", ownerOnly: true },
  { to: "/admin/activity", label: "Nhật ký hoạt động", ownerOnly: true },
  { to: "/admin/branches", label: "Chi nhánh" },
  { to: "/admin/cashflow", label: "Sổ quỹ" },
  { to: "/admin/ai-reports", label: "Báo cáo AI" },
] as const;

export function AdminLayout() {
  const session = useSession();
  const { logout, pending: loggingOut } = useLogout("/login");
  const { branchId, branches } = useActiveBranch();
  const branchAction = useAction();
  const role = session?.claims.role;

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col">
      {/* Top Primary Header Bar */}
      <header className="bg-[var(--color-bg-primary,#0070f4)] text-white px-4 lg:px-6 py-2.5 shadow-sm">
        <div className="mx-auto max-w-[1440px] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span className="shrink-0 whitespace-nowrap text-base font-bold tracking-tight">BF F&amp;B Admin</span>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              {role === "OWNER" && branches.length > 0 && (
                <select
                  aria-label="Chọn chi nhánh làm việc"
                  value={branchId}
                  disabled={branchAction.busy}
                  onChange={(event) => {
                    const selected = event.target.value;
                    if (selected && selected !== branchId) {
                      void branchAction.run(signal => selectBranch(selected, signal));
                    }
                  }}
                  className="min-w-0 max-w-full bg-[var(--color-bg-subtle,#f1f5f9)] text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-full outline-none cursor-pointer"
                >
                  {!branchId && <option value="">Chọn chi nhánh</option>}
                  {branches.map((b) => (
                    <option key={b.branchId} value={b.branchId}>
                      {b.branchName}
                    </option>
                  ))}
                </select>
              )}
              {role && (
                <NavLink
                  to="/admin/profile"
                  className={({ isActive }) =>
                    cn(
                      "inline-flex min-w-0 max-w-full items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors",
                      isActive
                        ? "bg-white text-[var(--color-bg-primary,#0070f4)]"
                        : "bg-white/15 hover:bg-white/25 text-white",
                    )
                  }
                  title="Xem hồ sơ tài khoản đang đăng nhập"
                >
                  <UserCircle2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">{session?.profile?.fullName?.trim() || ROLE_LABELS[role]}</span>
                </NavLink>
              )}
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-white/15 hover:bg-white/25 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                Đăng xuất
              </button>
            </div>
          </div>
          <nav aria-label="Điều hướng quản trị" className="flex flex-wrap items-center gap-1 border-t border-white/20 pt-2">
            {NAV_ITEMS.filter(item => !("ownerOnly" in item) || role === "OWNER").map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "px-2.5 py-1.5 lg:px-2 rounded-[var(--radius-md,8px)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0",
                    isActive
                      ? "bg-white text-[var(--color-bg-primary,#0070f4)]"
                      : "text-white/95 hover:bg-white/15",
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 py-6">
        {branchAction.message && <p role="alert" className="mb-4 text-sm text-red-700">{branchAction.message}</p>}
        <Outlet />
      </main>
    </div>
  );
}
