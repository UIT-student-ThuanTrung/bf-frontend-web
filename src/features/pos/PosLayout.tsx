import { NavLink, Outlet } from "react-router";
import { Clock, LayoutGrid, LogOut, Receipt, Tablet } from "lucide-react";
import { useIdleLogout } from "@/features/auth/useIdleLogout";
import { useLogout } from "@/shared/auth/useLogout";
import { useSession } from "@/shared/auth/useSession";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { deviceLoginPath, ROLE_LABELS } from "@/shared/auth/roles";
import { canRefund } from "@/features/pos/api/refund";
import { canUseRegister } from "@/features/pos/api/register";

function navClass({ isActive }: { isActive: boolean }) {
  return "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold " +
    (isActive ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900");
}

export function PosLayout() {
  const session = useSession();
  const { logout, pending: loggingOut } = useLogout(deviceLoginPath("pos"));
  useIdleLogout(logout, false);
  const { branch } = useActiveBranch();
  const role = session?.claims.role;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--color-bg-canvas,#f8fafc)]">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-700 text-white">
            <Tablet aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="font-bold leading-tight text-slate-900">BF POS</p>
            <p className="truncate text-xs text-slate-600">{branch?.branchName ?? session?.tenantName ?? "Cửa hàng"}</p>
          </div>
        </div>

        <nav aria-label="Chức năng POS" className="order-last flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
          <NavLink to="/pos/tables" className={navClass}>
            <LayoutGrid aria-hidden="true" className="h-4 w-4" /> Sơ đồ bàn
          </NavLink>
          {canUseRegister(role) && <NavLink to="/pos/shift" className={navClass}>
            <Clock aria-hidden="true" className="h-4 w-4" /> Ca làm việc
          </NavLink>}
          {canRefund(role) && <NavLink to="/pos/refunds" className={navClass}>
            <Receipt aria-hidden="true" className="h-4 w-4" /> Hoàn tiền
          </NavLink>}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          {role && <span className="hidden text-xs font-semibold text-slate-600 lg:inline">{ROLE_LABELS[role]}</span>}
          {role !== "OWNER" && <NavLink to="/device/setup?area=pos" className={navClass}>Đổi gian hàng</NavLink>}
          <button
            type="button"
            disabled={loggingOut}
            aria-label="Đăng xuất / Đổi nhân viên"
            onClick={() => void logout()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" /> Đổi nhân viên
          </button>
        </div>
      </header>

      <main className="min-h-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
