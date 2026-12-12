import { NavLink, Outlet } from "react-router";
import { LogOut, UserCircle2 } from "lucide-react";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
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
  { to: "/admin/inventory", label: "Kho" },
  { to: "/admin/cashflow", label: "Sổ quỹ" },
  { to: "/admin/ai-reports", label: "Báo cáo AI" },
] as const;

export function AdminLayout() {
  const session = useSession();
  const logout = useLogout("/login");
  const { branchId, branches, setBranchId } = useActiveBranch();
  const role = session?.claims.role;

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col">
      {/* Top Primary Header Bar */}
      <header className="bg-[var(--color-bg-primary,#0070f4)] text-white px-4 lg:px-6 py-2.5 shadow-sm">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-bold text-base tracking-tight whitespace-nowrap shrink-0">BF F&amp;B Admin</span>
            <nav className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      "px-2.5 py-1.5 rounded-[var(--radius-md,8px)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0",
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

          <div className="flex items-center gap-2 shrink-0">
            {branches.length > 0 && (
              <select
                aria-label="Chọn chi nhánh làm việc"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="bg-[var(--color-bg-subtle,#f1f5f9)] text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-full outline-none cursor-pointer"
              >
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
                    "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap",
                    isActive
                      ? "bg-white text-[var(--color-bg-primary,#0070f4)]"
                      : "bg-white/15 hover:bg-white/25 text-white",
                  )
                }
                title="Xem hồ sơ tài khoản đang đăng nhập"
              >
                <UserCircle2 className="w-4 h-4 shrink-0" />
                <span>{session?.profile?.fullName?.trim() || ROLE_LABELS[role]}</span>
              </NavLink>
            )}

            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-white/15 hover:bg-white/25 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 py-6">
        <Outlet />
      </main>
    </div>
  );
}
