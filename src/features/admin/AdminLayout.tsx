import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { LayoutDashboard, Utensils, BookOpen, Users, Receipt, Bot, LogOut } from "lucide-react";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { cn } from "@/shared/lib/utils";

const NAV_ITEMS = [
  { to: "/admin/ingredients", label: "Nguyên liệu", icon: BookOpen },
  { to: "/admin/stock", label: "Tồn kho", icon: Receipt },
  { to: "/warehouse", label: "App Kho", icon: LayoutDashboard },
  { to: "/admin/dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { to: "/admin/menu", label: "Thực đơn & Nhóm món", icon: Utensils },
  { to: "/admin/recipes", label: "Định lượng (BOM)", icon: BookOpen },
  { to: "/admin/employees", label: "Nhân viên & Phân quyền", icon: Users },
  { to: "/pos/shift", label: "Ca làm việc", icon: LayoutDashboard },
  { to: "/admin/cashflow", label: "Sổ quỹ (Thu / Chi)", icon: Receipt },
  { to: "/admin/ai-reports", label: "Báo cáo thông minh (AI)", icon: Bot },
] as const;

export function AdminLayout() {
  const session = useSession();
  const location = useLocation();
  const inventory = ["/admin/ingredients", "/admin/stock", "/admin/recipes"].includes(location.pathname);
  const [open, setOpen] = useState(false);
  const { logout, pending: loggingOut } = useLogout("/login");
  const role = session?.claims.role;

  return (
    <div className={cn("min-h-screen bg-slate-50 flex", inventory && "inventory-admin-shell")}>
      <aside data-open={open} className="w-64 bg-slate-900 text-slate-100 flex flex-col justify-between shrink-0">
        <div>
          <div className="h-16 flex items-center px-6 border-b border-slate-800 gap-2">
            <div className="h-8 w-8 rounded bg-indigo-500 flex items-center justify-center font-bold text-white text-sm">
              BF
            </div>
            <span className="font-semibold text-sm tracking-wide">Quản Trị</span>
          </div>

          <nav className="p-4 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to} onClick={() => setOpen(false)}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
                      isActive ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white",
                    )
                  }
                >
                  <Icon className="w-4 h-4" /> {item.label}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800">
          <button
            type="button"
            disabled={loggingOut} onClick={() => void logout()}
            className="flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" /> Đăng xuất
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between">
          {inventory && <button type="button" className="inventory-menu" aria-expanded={open} onClick={() => setOpen(value => !value)}>Menu quản trị</button>}
          <h1 className="text-base font-semibold text-slate-800">Cổng Quản Trị Hệ Thống</h1>
          {role && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
              {ROLE_LABELS[role]}
            </span>
          )}
        </header>
        <main className="p-8 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
