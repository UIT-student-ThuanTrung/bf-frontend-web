import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { useLogout } from "@/shared/auth/useLogout";

export function PlatformLayout() {
  const [open, setOpen] = useState(false);
  const { logout, pending: loggingOut } = useLogout("/platform/login");
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? "block rounded-xl bg-[#0070F4] px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm"
      : "block rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white";
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 text-slate-900">
      <aside className="w-full md:w-64 shrink-0 bg-slate-900 text-slate-100 p-4 flex flex-col gap-4" data-open={open}>
        <div className="flex items-center justify-between gap-2 px-1">
          <div>
            <strong className="text-lg font-bold tracking-tight text-white">BF · Quản trị nền tảng</strong>
            <p className="text-xs text-slate-400">Toàn bộ gian hàng</p>
          </div>
          <button
            type="button"
            className="md:hidden rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200"
            aria-expanded={open}
            aria-controls="platform-nav"
            onClick={() => setOpen(v => !v)}
          >
            Điều hướng
          </button>
        </div>
        <nav id="platform-nav" className={open ? "grid gap-1.5" : "hidden md:grid gap-1.5"}>
          <NavLink to="/platform/tenants" className={linkClass}>Gian hàng</NavLink>
          <NavLink to="/platform/audit" className={linkClass}>Nhật ký kiểm toán</NavLink>
        </nav>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3.5 shadow-xs">
          <span className="text-sm font-semibold text-slate-700">Quản trị viên nền tảng</span>
          <button
            type="button"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            disabled={loggingOut}
            onClick={() => void logout()}
          >
            {loggingOut ? "Đang đăng xuất…" : "Đăng xuất"}
          </button>
        </header>
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
