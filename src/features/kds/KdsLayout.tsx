import { Outlet } from "react-router";
import { useIdleLogout } from "@/features/auth/useIdleLogout";
import { useLogout } from "@/shared/auth/useLogout";

export interface KdsLayoutContext {
  logout: () => Promise<void>;
  loggingOut: boolean;
}

export function KdsLayout() {
  const { logout, pending: loggingOut } = useLogout("/device/login");
  useIdleLogout(logout, true);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#eef2f6] text-slate-900 overflow-hidden select-none">
      <main className="flex-1 min-h-0 flex flex-col">
        <Outlet context={{ logout, loggingOut } satisfies KdsLayoutContext} />
      </main>
    </div>
  );
}
