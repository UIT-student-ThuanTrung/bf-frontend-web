import { useState } from "react";
import { Link } from "react-router";
import { ChefHat, LayoutDashboard, Tablet, Warehouse } from "lucide-react";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { canAccessArea, defaultRouteForRole, deviceLanding } from "@/shared/auth/roles";
import { LogoutConfirmation } from "@/shared/auth/StaffAccount";
import { useSession } from "@/shared/auth/useSession";
import { useLogout } from "@/shared/auth/useLogout";

const spaces = [
  { area: "admin", label: "Quản trị cửa hàng", Icon: LayoutDashboard },
  { area: "pos", label: "Bán hàng POS", Icon: Tablet },
  { area: "kds", label: "Bếp / Bar", Icon: ChefHat },
  { area: "warehouse", label: "Kho", Icon: Warehouse },
] as const;

export function ManagerWorkspaces() {
  const session = useSession();
  const { branch } = useActiveBranch();
  const { logout, pending } = useLogout("/device/login");
  const [confirm, setConfirm] = useState(false);
  const role = session?.claims.role;
  if (!session || role !== "MANAGER") return null;
  const name = session.profile?.fullName || session.profile?.username;
  function destination(area: typeof spaces[number]["area"]) {
    if (area === "admin") return defaultRouteForRole("MANAGER");
    if (area === "warehouse") return "/admin/stock";
    return deviceLanding(area, "MANAGER");
  }
  return <main className="grid min-h-screen place-items-center bg-slate-100 p-4">
    <section aria-labelledby="workspace-title" className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="break-words text-lg font-semibold">Xin chào{name && ", " + name}</p>
      <p className="mt-1 text-sm text-slate-600">{["Quản lý", branch?.branchName || session.profile?.tenantName].filter(Boolean).join(" · ")}</p>
      <h1 id="workspace-title" className="my-5 text-2xl font-bold text-slate-900">Chọn khu vực làm việc</h1>
      <nav aria-label="Khu vực làm việc" className="grid gap-3 sm:grid-cols-2">
        {spaces.filter(item => canAccessArea(role, item.area)).map(({ area, label, Icon }) =>
          <Link key={area} replace to={destination(area)}
            className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 font-semibold text-slate-900 hover:border-blue-500 hover:bg-blue-50 focus-visible:ring-2">
            <Icon aria-hidden="true" className="h-6 w-6 text-blue-700" />{label}
          </Link>)}
      </nav>
      <button type="button" className="mt-5 min-h-11 text-sm font-semibold text-slate-600" disabled={pending} onClick={() => setConfirm(true)}>Đăng xuất</button>
      {confirm && <LogoutConfirmation logout={logout} loggingOut={pending} close={() => setConfirm(false)} />}
    </section>
  </main>;
}
