import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog } from "@/shared/ui/Dialog";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { registers } from "@/features/pos/api/register";
import { counter } from "@/features/pos/api/shift";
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
  const [panel, setPanel] = useState<"profile" | "logout">();
  const staff = role === "CASHIER" || role === "WAITER";
  const location = useQuery({
    queryKey: ["pos-current-branch", getSessionEpoch(), session?.claims.branchId],
    enabled: staff && !!session?.claims.branchId, retry: false, staleTime: 60000,
    queryFn: async ({signal}) => {
      const value = await apiClient<{branchId:string; name:string}>("/api/v1/auth/staffs/current-branch", {signal});
      if (value.branchId !== session?.claims.branchId || !value.name) throw new Error("Sai chi nhánh");
      return value.name;
    },
  });
  const store = session?.tenantName ?? session?.profile?.tenantName ?? "Cửa hàng";
  const branchName = branch?.branchName ?? location.data;
  const name = session?.profile?.fullName || session?.profile?.username || (role && ROLE_LABELS[role]);
  const close = () => setPanel(undefined);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--color-bg-canvas,#f8fafc)]">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-3 py-2 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-700 text-white">
            <Tablet aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="font-bold leading-tight text-slate-900">BF POS</p>
            <p className="truncate text-xs text-slate-600">{branchName || store}</p>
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
          <button type="button" className="min-h-11 max-w-44 truncate rounded-lg bg-blue-50 px-3 font-semibold text-blue-800"
            aria-label="Thông tin của tôi" onClick={() => setPanel("profile")}>{name} ▾</button>
          <button
            type="button"
            disabled={loggingOut}
            aria-label="Đăng xuất / Đổi nhân viên"
            onClick={() => setPanel("logout")}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" /> Đổi nhân viên
          </button>
        </div>
      </header>

      {panel === "profile" && <Dialog title="Thông tin của tôi" onClose={close}>
        <div className="grid gap-3 py-3">
          <strong>{name}</strong>
          {session?.profile?.username && <p>Tài khoản · {session.profile.username}</p>}
          <p>Vai trò · {role && ROLE_LABELS[role]}</p>
          <p>Gian hàng · {store}</p>
          <p>Chi nhánh · {branchName ?? (location.isLoading ? "Đang tải…" : "Chưa đọc được chi nhánh")}</p>
          {role === "CASHIER" && <MyCounter />}
          {role !== "OWNER" && <div className="border-t pt-3">
            <h3>Thiết lập thiết bị</h3>
            <NavLink className="inline-block py-3 font-semibold text-blue-700" to="/device/setup?area=pos">Đổi gian hàng</NavLink>
            <p className="text-sm">Cần chủ quán hoặc quản lý phê duyệt.</p>
          </div>}
        </div>
      </Dialog>}
      {panel === "logout" && <Dialog title="Bạn muốn đổi nhân viên?" busy={loggingOut} onClose={close}>
        <p className="my-3">Bạn sẽ đăng xuất khỏi tài khoản {name}. Thiết bị vẫn giữ gian hàng {store}.</p>
        {role === "CASHIER" && <p>Đăng xuất không chốt ca. Nếu bàn giao két, hãy kiểm đếm và chốt ca trước.</p>}
        <div className="my-4 flex flex-wrap gap-3">
          <button type="button" disabled={loggingOut} onClick={close}>Ở lại</button>
          <button type="button" className="primary" disabled={loggingOut} onClick={() => void logout()}>Xác nhận đăng xuất</button>
        </div>
      </Dialog>}
      <main className="min-h-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}

function MyCounter() {
  const current = useQuery({
    queryKey: ["pos-my-counter", getSessionEpoch()], gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const device = (await registers(signal)).current;
      if (!device) return "Chưa gắn quầy";
      const state = await counter(device.deviceId, signal);
      const labels = {IDLE:"Chưa mở ca", OPENING:"Đang mở ca", PREPARED:"Đã chuẩn bị", OPEN:"Ca đang mở",
        OCCUPIED:"Quầy đang bận", VARIANCE_REVIEW:"Chờ duyệt chênh lệch", CLOSED:"Đã chốt ca"};
      return device.label + " · " + labels[state.status];
    },
  });
  return <p>{current.isError ? "Không đọc được thông tin quầy." : current.data ?? "Đang kiểm tra quầy…"}</p>;
}
