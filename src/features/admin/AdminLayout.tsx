import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { ChevronDown, LogOut, UserCircle2 } from "lucide-react";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { selectBranch } from "@/features/inventory/api/branch-api";
import { useAction } from "@/shared/lib/use-action";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { cn } from "@/shared/lib/utils";

interface NavChild {
  to: string;
  label: string;
  ownerOnly?: boolean;
}

interface NavGroup {
  id: string;
  label: string;
  to?: string;
  children?: NavChild[];
}

const NAV_GROUPS: NavGroup[] = [
  { id: "dashboard", label: "Tổng quan", to: "/admin/dashboard" },
  {
    id: "menu-tables",
    label: "Thực đơn & Bàn",
    children: [
      { to: "/admin/menu", label: "Thực đơn" },
      { to: "/admin/tables", label: "Sơ đồ bàn" },
      { to: "/admin/recipes", label: "Định lượng & Công thức" },
    ],
  },
  {
    id: "ops-kds",
    label: "Máy in & KDS",
    children: [
      { to: "/admin/printers", label: "Máy in & Két tiền" },
      { to: "/admin/kitchen-stations", label: "Trạm KDS Bếp/Bar" },
      { to: "/admin/orders", label: "Đơn hàng & Hoàn đơn" },
      { to: "/pos/shift", label: "Ca làm việc POS" },
    ],
  },
  {
    id: "inventory",
    label: "Kho & AI OCR",
    children: [
      { to: "/admin/ingredients", label: "Nguyên liệu" },
      { to: "/admin/stock", label: "Tồn kho & Bán thành phẩm" },
      { to: "/admin/purchase-receipts", label: "Phiếu nhập" },
      { to: "/admin/stocktakes", label: "Kiểm kê" },
      { to: "/admin/ai-ocr", label: "AI Bill OCR" },
    ],
  },
  {
    id: "finance-staff",
    label: "Tài chính & Nhân sự",
    children: [
      { to: "/admin/sales", label: "Doanh thu", ownerOnly: true },
      { to: "/admin/cashflow", label: "Sổ quỹ" },
      { to: "/admin/employees", label: "Nhân viên & VietQR" },
      { to: "/admin/vietqr-reconciliation", label: "Đối soát VietQR" },
    ],
  },
  {
    id: "system",
    label: "Hệ thống",
    children: [
      { to: "/admin/branches", label: "Chi nhánh" },
      { to: "/admin/activity", label: "Nhật ký hoạt động", ownerOnly: true },
      { to: "/admin/ai-reports", label: "Báo cáo AI" },
    ],
  },
];

export function AdminLayout() {
  const session = useSession();
  const location = useLocation();
  const { logout, pending: loggingOut } = useLogout("/login");
  const { branchId, branches } = useActiveBranch();
  const branchAction = useAction();
  const role = session?.claims.role;

  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setOpenGroupId(null);
  }, [location.pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenGroupId(null);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas,#f8fafc)] flex flex-col">
      {/* Single-Row Figma Primary Header Bar (#0070F4) */}
      <header className="sticky top-0 z-40 bg-[var(--color-bg-primary,#0070f4)] text-white px-4 lg:px-6 h-14 shadow-sm flex items-center">
        <div className="mx-auto max-w-[1440px] w-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <NavLink
              to="/admin/dashboard"
              className="shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-white hover:opacity-95"
            >
              BF F&amp;B Admin
            </NavLink>

            <nav ref={navRef} aria-label="Điều hướng quản trị" className="flex items-center gap-1">
              {NAV_GROUPS.map((group) => {
                if (group.to) {
                  return (
                    <NavLink
                      key={group.id}
                      to={group.to}
                      className={({ isActive }) =>
                        cn(
                          "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap",
                          isActive
                            ? "bg-white text-[var(--color-bg-primary,#0070f4)] shadow-sm"
                            : "text-white/90 hover:bg-white/15 hover:text-white",
                        )
                      }
                    >
                      {group.label}
                    </NavLink>
                  );
                }

                const visibleChildren = (group.children ?? []).filter((c) => !c.ownerOnly || role === "OWNER");
                const isGroupActive = visibleChildren.some((c) => location.pathname.startsWith(c.to));
                const isOpen = openGroupId === group.id;

                return (
                  <div key={group.id} className="relative">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenGroupId((prev) => (prev === group.id ? null : group.id))}
                      className={cn(
                        "inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap",
                        isGroupActive
                          ? "bg-white text-[var(--color-bg-primary,#0070f4)] shadow-sm"
                          : isOpen
                            ? "bg-white/20 text-white"
                            : "text-white/90 hover:bg-white/15 hover:text-white",
                      )}
                    >
                      <span>{group.label}</span>
                      <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", isOpen && "rotate-180")} />
                    </button>

                    {isOpen && (
                      <div className="absolute left-0 top-full mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-50">
                        {visibleChildren.map((child) => (
                          <NavLink
                            key={child.to}
                            to={child.to}
                            onClick={() => setOpenGroupId(null)}
                            className={({ isActive }) =>
                              cn(
                                "block px-3.5 py-2 text-xs font-semibold transition-colors",
                                isActive
                                  ? "bg-[var(--color-bg-primary-soft,#eff6ff)] text-[var(--color-bg-primary,#0070f4)]"
                                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900",
                              )
                            }
                          >
                            {child.label}
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {role === "OWNER" && branches.length > 0 && (
              <select
                aria-label="Chọn chi nhánh làm việc"
                value={branchId}
                disabled={branchAction.busy}
                onChange={(event) => {
                  const selected = event.target.value;
                  if (selected && selected !== branchId) {
                    void branchAction.run((signal) => selectBranch(selected, signal));
                  }
                }}
                className="max-w-[210px] bg-[var(--color-bg-subtle,#f1f5f9)] text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-full outline-none cursor-pointer truncate"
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
                    "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors max-w-[140px]",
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/15 hover:bg-white/25 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto p-6">
        {branchAction.message && <p role="alert" className="mb-4 text-sm text-red-700">{branchAction.message}</p>}
        <Outlet />
      </main>
    </div>
  );
}
