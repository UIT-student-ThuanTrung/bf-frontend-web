import { Outlet } from "react-router";
import { UtensilsCrossed, Home, Volume2, Wifi } from "lucide-react";
import { useIdleLogout } from "@/features/auth/useIdleLogout";
import { useLogout } from "@/shared/auth/useLogout";

export function KdsLayout() {
  const { logout, pending: loggingOut } = useLogout("/device/login");
  useIdleLogout(logout, true);

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden select-none">
      <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded bg-amber-600 flex items-center justify-center font-bold text-white">
            <UtensilsCrossed className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-none text-slate-100">KDS Bếp / Pha Chế</h1>
            <span className="text-[10px] text-amber-400">Kitchen Display System</span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 text-slate-400">
            <Wifi className="w-3.5 h-3.5" />
            <span>Realtime: chưa kết nối</span>
          </div>
          <button
            type="button"
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 rounded text-slate-300"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Chuông thông báo: Bật</span>
          </button>
          <button
            type="button"
            disabled={loggingOut} onClick={() => void logout()}
            aria-label="Đăng xuất / Đổi nhân viên"
            className="min-h-12 min-w-12 text-lg flex items-center gap-2 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 rounded text-slate-300 transition-colors"
          >
            <Home className="w-3.5 h-3.5" /> Đăng xuất / Đổi nhân viên
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        <Outlet />
      </main>
    </div>
  );
}
