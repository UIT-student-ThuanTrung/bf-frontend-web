import { canUseRegister } from "@/features/pos/api/register";
import { Link, Outlet } from "react-router";
import { Tablet, Home, Clock, Wifi } from "lucide-react";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { ROLE_LABELS } from "@/shared/auth/roles";

export function PosLayout() {
  const session = useSession();
  const { logout, pending: loggingOut } = useLogout("/device/login");
  const role = session?.claims.role;

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 overflow-hidden select-none">
      <header className="h-14 bg-emerald-700 text-white px-4 flex items-center justify-between shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded bg-emerald-800 flex items-center justify-center font-bold text-white">
            <Tablet className="w-4 h-4" />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-sm font-bold leading-none">Web POS &amp; Tablet</h1>
            <span className="text-[10px] text-emerald-200">Giao diện Bán hàng Cảm ứng</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {canUseRegister(role) && <Link className="min-h-12 min-w-12 inline-flex items-center px-2 text-base font-semibold" to="/pos/shift">Ca làm việc</Link>}
          <div className="hidden lg:flex items-center gap-1.5 text-emerald-100">
            <Wifi className="w-3.5 h-3.5 text-emerald-300" />
            <span>Realtime: chưa kết nối</span>
          </div>
          {role && (
            <div className="hidden md:flex items-center gap-1.5 text-emerald-100">
              <Clock className="w-3.5 h-3.5" />
              <span>{ROLE_LABELS[role]}</span>
            </div>
          )}
          <button
            type="button"
            disabled={loggingOut} onClick={() => void logout()}
            aria-label="Đăng xuất / Đổi nhân viên"
            className="min-h-12 min-w-12 text-lg flex items-center gap-2 bg-emerald-800 hover:bg-emerald-900 px-2.5 py-1.5 rounded transition-colors"
          >
            <Home className="w-4 h-4" /><span className="hidden md:inline">Đăng xuất / Đổi nhân viên</span><span className="md:hidden">Thoát</span>
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        <Outlet />
      </main>
    </div>
  );
}
