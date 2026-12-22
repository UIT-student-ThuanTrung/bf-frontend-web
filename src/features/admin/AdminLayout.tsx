import { AssistantWorkspace } from "./pages/SalesAssistant";
import { getSessionEpoch } from "@/shared/auth/session";
import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { ChevronDown, LogOut, Menu, UserCircle2 } from "lucide-react";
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
  { id: "orders", label: "Đơn hàng", to: "/admin/orders" },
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
      { to: "/admin/shifts", label: "Ca làm việc" },
      { to: "/admin/employees", label: "Nhân viên" },
      { to: "/admin/payment-settings", label: "Cấu hình thanh toán", ownerOnly: true },
      { to: "/admin/vietqr-reconciliation", label: "Đối soát chuyển khoản QR" },
    ],
  },
  {
    id: "system",
    label: "Hệ thống",
    children: [
      { to: "/admin/branches", label: "Chi nhánh" },
      { to: "/admin/activity", label: "Nhật ký hoạt động", ownerOnly: true },
      { to: "/admin/ai-reports", label: "Báo cáo AI", ownerOnly: true },
    ],
  },
];

export function AdminLayout() {
  const session = useSession();
  const location = useLocation();
  const { logout, pending: loggingOut } = useLogout("/login");
  const { branchId, branch, branches } = useActiveBranch();
  const branchAction = useAction();
  const role = session?.claims.role;

  const scope = [getSessionEpoch(), session?.claims.tenantId, session?.claims.subject, session?.claims.branchId].join(":");
  const assistant = role === "OWNER" && session?.claims.branchId && branchId === session.claims.branchId;

  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setOpenGroupId(null);
    setMobileOpen(false);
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
      <header className="sticky top-0 z-40 bg-[var(--color-bg-primary,#0070f4)] px-3 py-2 text-white shadow-sm sm:px-5">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="contents">
            <NavLink
              to="/admin/dashboard"
              className="min-w-0 text-sm font-bold tracking-tight text-white hover:opacity-95"
            >
              BF · Quản trị cửa hàng
              {session?.tenantName && <span className="block max-w-48 truncate text-xs font-medium text-blue-100">{session.tenantName}</span>}
            </NavLink>

            <nav ref={navRef} id="store-admin-navigation" aria-label="Điều hướng quản trị" className={cn("order-last w-full flex-wrap items-center gap-1 lg:order-none lg:flex lg:w-auto", mobileOpen ? "flex" : "hidden")}>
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
                      <div className="mt-1 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg lg:absolute lg:left-0 lg:top-full lg:w-56">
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

          <div className="flex min-w-0 flex-wrap items-center gap-2">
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
                className="max-w-[42vw] cursor-pointer truncate rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 focus-visible:ring-2 focus-visible:ring-white sm:max-w-[210px]"
              >
                {!branchId && <option value="">Chọn chi nhánh</option>}
                {branches.map((b) => (
                  <option key={b.branchId} value={b.branchId}>
                    {b.branchName}
                  </option>
                ))}
              </select>
            )}
            {role === "MANAGER" && branch && <span className="max-w-44 truncate rounded-full bg-white/15 px-2.5 py-1.5 text-xs" title={branch.branchName}>{branch.branchName}</span>}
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
                <span className="truncate">{ROLE_LABELS[role]}</span>
              </NavLink>
            )}
            <button
              type="button"
              aria-label="Đăng xuất"
              disabled={loggingOut}
              onClick={() => void logout()}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-white/25 xl:min-h-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Đăng xuất</span>
            </button>
            <button type="button" aria-label="Menu quản trị" aria-controls="store-admin-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)} className="grid h-11 w-11 place-items-center rounded-lg bg-white/15 lg:hidden">
              <Menu aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 p-3 sm:p-6">
        {branchAction.message && <MessageBox tone="error">{branchAction.message}</MessageBox>}
        {assistant ? <AssistantWorkspace key={scope} scope={scope}>
          <div className="pb-20 print:pb-0"><Outlet /></div>
        </AssistantWorkspace> : <Outlet />}
      </main>
    </div>
  );
}
