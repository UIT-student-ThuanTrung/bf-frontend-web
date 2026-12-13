import { useState } from "react";
import { Link, Outlet } from "react-router";
import { Tablet, Home, Clock, Wifi, Lock } from "lucide-react";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { canUseRegister } from "@/features/pos/api/register";
import { PosPinLockModal } from "@/features/auth/components/PosPinLockModal";

export function PosLayout() {
  const session = useSession();
  const { logout, pending: loggingOut } = useLogout("/device/login");
  const { branch } = useActiveBranch();
  const role = session?.claims.role;
  const [locked, setLocked] = useState(false);

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--color-bg-canvas,#f8fafc)] overflow-hidden select-none">
      <header className="h-14 bg-[var(--color-bg-primary,#0070f4)] text-white px-4 flex items-center justify-between shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center font-bold text-white">
            <Tablet className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-none">BF POS • {branch?.branchName ?? "Cửa hàng"}</h1>
            <span className="text-[10px] text-blue-100">Sơ đồ bàn Realtime (/ws/tables) &amp; VietQR động</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="hidden sm:flex items-center gap-1.5 text-blue-100">
            <Wifi className="w-3.5 h-3.5 text-emerald-300" />
            <span>STOMP /ws/tables</span>
          </div>
          {canUseRegister(role) && (
            <Link to="/pos/shift" className="rounded-md bg-white/15 px-2.5 py-1.5 font-semibold hover:bg-white/25">
              Ca làm việc
            </Link>
          )}
          {role && (
            <div className="flex items-center gap-1.5 text-blue-50 font-semibold">
              <Clock className="w-3.5 h-3.5" />
              <span>{ROLE_LABELS[role]}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setLocked(true)}
            className="flex items-center gap-1 bg-white/15 hover:bg-white/25 px-2.5 py-1.5 rounded-md font-semibold transition-colors"
          >
            <Lock className="w-3.5 h-3.5" /> Khóa PIN
          </button>
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => void logout()}
            className="flex items-center gap-1 bg-white/15 hover:bg-white/25 px-2.5 py-1.5 rounded-md font-semibold transition-colors"
          >
            <Home className="w-3.5 h-3.5" /> Đăng xuất ca
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        <Outlet />
      </main>

      <PosPinLockModal
        open={locked}
        branchLabel={`${branch?.branchName ?? "Cửa hàng"} • Ca hiện tại`}
        onUnlock={(pin) => {
          if (pin.length >= 4) {
            setLocked(false);
            return true;
          }
          return false;
        }}
        onLogout={() => {
          setLocked(false);
          void logout();
        }}
      />
    </div>
  );
}
