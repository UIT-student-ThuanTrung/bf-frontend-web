import { Link, Outlet } from "react-router";
import { Tablet, Home, Clock } from "lucide-react";
import { useIdleLogout } from "@/features/auth/useIdleLogout";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { deviceLoginPath, ROLE_LABELS } from "@/shared/auth/roles";
import { canRefund } from "@/features/pos/api/refund";
import { canUseRegister } from "@/features/pos/api/register";

export function PosLayout() {
  const session = useSession();
  const { logout, pending: loggingOut } = useLogout(deviceLoginPath("pos"));
  useIdleLogout(logout, false);
  const { branch } = useActiveBranch();
  const role = session?.claims.role;

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--color-bg-canvas,#f8fafc)] overflow-hidden select-none">
      <header className="h-14 bg-[var(--color-bg-primary,#0070f4)] text-white px-4 flex items-center justify-between shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center font-bold text-white">
            <Tablet className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-none">BF POS • {branch?.branchName ?? "Cửa hàng"}</h1>
            <span className="hidden sm:block text-[10px] text-blue-100">Sơ đồ bàn Realtime (/ws/tables) &amp; VietQR động</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {canRefund(role) && (
            <Link to="/pos/refunds" className="inline-flex min-h-12 items-center rounded-md bg-white/15 px-2 text-base font-semibold">
              Hoàn tiền
            </Link>
          )}
          {canUseRegister(role) && (
            <Link to="/pos/shift" className="rounded-md bg-white/15 px-2.5 py-1.5 font-semibold hover:bg-white/25">
              Ca làm việc
            </Link>
          )}
          {role && (
            <div className="hidden md:flex items-center gap-1.5 text-blue-50 font-semibold">
              <Clock className="w-3.5 h-3.5" />
              <span>{ROLE_LABELS[role]}</span>
            </div>
          )}
          <button
            type="button"
            disabled={loggingOut} aria-label="Đăng xuất / Đổi nhân viên"
            onClick={() => void logout()}
            className="flex min-h-12 items-center gap-1 bg-white/15 hover:bg-white/25 px-2.5 py-1.5 rounded-md font-semibold transition-colors"
          >
            <Home className="w-3.5 h-3.5" /> Đổi nhân viên
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        <Outlet />
      </main>

    </div>
  );
}
