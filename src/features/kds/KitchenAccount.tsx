import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import { getSessionEpoch } from "@/shared/auth/session";
import { useState } from "react";
import { Link } from "react-router";
import { LogOut, UserRound } from "lucide-react";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { useSession } from "@/shared/auth/useSession";
import { Dialog } from "@/shared/ui/Dialog";
import type { KdsLayoutContext } from "./KdsLayout";

export function KitchenAccount({ logout, loggingOut }: KdsLayoutContext) {
  const session = useSession();
  const { branch } = useActiveBranch();
  const [panel, setPanel] = useState<"profile" | "logout">();
  const branchId = session?.claims.branchId;
  const current = useQuery({
    queryKey: ["kds-current-branch", getSessionEpoch(), session?.claims.tenantId, branchId],
    enabled: session?.claims.role === "KITCHEN" && !!branchId,
    retry: false,
    staleTime: 60000,
    queryFn: async ({ signal }) => {
      const value = await apiClient<{ branchId: string; name: string }>("/api/v1/auth/staffs/current-branch", { signal });
      if (value.branchId !== branchId || !value.name?.trim()) throw new Error("Không xác định được chi nhánh");
      return value.name;
    },
  });
  if (!session) return null;

  const role = session.claims.role;
  const name = session.profile?.fullName?.trim() || session.profile?.username || "Chưa có tên";
  const store = session.tenantName || session.profile?.tenantName;
  const location = (role === "KITCHEN" ? current.data : branch?.branchName)
    || (current.isLoading ? "Đang tải chi nhánh…" : "Chưa đọc được chi nhánh");
  const close = () => setPanel(undefined);

  return <>
    <button type="button" aria-label="Thông tin của tôi" onClick={() => setPanel("profile")}
      className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-lg bg-slate-800 px-3 py-1 text-left hover:bg-slate-700">
      <UserRound aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" />
      <span className="min-w-0 max-w-52 text-xs sm:max-w-56 2xl:max-w-72">
        <span className="flex gap-2">
          <strong className="truncate text-sm">{name}</strong>
          <span className="shrink-0 self-center text-amber-200">{ROLE_LABELS[role]}</span>
        </span>
        <span className="block truncate text-slate-200">{location}</span>
      </span>
    </button>
    <button type="button" aria-label="Đổi nhân viên" disabled={loggingOut} onClick={() => setPanel("logout")}
      className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 text-xs font-semibold hover:bg-white/20">
      <LogOut aria-hidden="true" className="h-4 w-4" /> <span className="hidden sm:inline">Đổi nhân viên</span>
    </button>
    {panel === "profile" && <Dialog title="Thông tin của tôi" onClose={close}>
      <div className="my-4 space-y-2 break-words text-slate-900">
        <p><strong>{name}</strong> · {ROLE_LABELS[role]}</p>
        {store && <p>Cửa hàng · {store}</p>}
        <p>Chi nhánh · {location}</p>
        {role !== "OWNER" && <Link className="inline-flex items-center font-semibold text-blue-700" to="/device/setup?area=kds">Đổi gian hàng</Link>}
      </div>
    </Dialog>}
    {panel === "logout" && <Dialog title="Bạn muốn đổi nhân viên?" busy={loggingOut} onClose={close}>
      <p className="my-3 break-words text-slate-900">Bạn sẽ đăng xuất khỏi tài khoản <strong>{name}</strong> để nhân viên khác đăng nhập.</p>
      <div className="my-4 flex flex-wrap gap-3">
        <button type="button" disabled={loggingOut} onClick={close}>Ở lại</button>
        <button type="button" className="primary" disabled={loggingOut} onClick={() => void logout()}>Xác nhận đăng xuất</button>
      </div>
    </Dialog>}
  </>;
}
