import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { ChevronDown, LogOut, MonitorCog, UserRound } from "lucide-react";
import { Dialog } from "@/shared/ui/Dialog";
import { ROLE_LABELS } from "./roles";
import { useSession } from "./useSession";

type Exit = { logout: () => Promise<void>; loggingOut: boolean; disabled?: boolean };

export function LogoutConfirmation({ logout, loggingOut, disabled, close }: Exit & { close: () => void }) {
  const session = useSession();
  if (!session) return null;
  const name = session.profile?.fullName?.trim() || session.profile?.username || ROLE_LABELS[session.claims.role];
  const store = session.tenantName || session.profile?.tenantName;
  return createPortal(<Dialog title="Xác nhận đăng xuất?" busy={loggingOut} onClose={close}>
    <div className="my-4 grid gap-3 break-words text-slate-900">
      <p>Bạn sẽ đăng xuất khỏi tài khoản <strong>{name}</strong>. Thiết bị vẫn giữ gian hàng{store ? " " + store : ""} để nhân viên khác đăng nhập.</p>
      {session.claims.role === "CASHIER" && <p>Đăng xuất không chốt ca. Nếu bàn giao két, hãy kiểm đếm và chốt ca trước.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={loggingOut} onClick={close}>Ở lại</button>
        <button type="button" className="primary" disabled={disabled || loggingOut} onClick={() => void logout()}>
          {loggingOut ? "Đang đăng xuất…" : "Xác nhận đăng xuất"}
        </button>
      </div>
    </div>
  </Dialog>, document.body);
}

type AccountProps = Exit & { area: "pos" | "kds" | "warehouse"; branch: string; children?: ReactNode };

export function StaffAccount({ area, branch, children, ...exit }: AccountProps) {
  const session = useSession();
  const [panel, setPanel] = useState<"profile" | "logout">();
  if (!session) return null;
  const role = session.claims.role;
  const name = session.profile?.fullName?.trim() || session.profile?.username || ROLE_LABELS[role];
  const store = session.tenantName || session.profile?.tenantName;
  const close = () => setPanel(undefined);
  const disabled = exit.disabled || exit.loggingOut;
  const theme = area === "kds" ? "bg-slate-800 text-white hover:bg-slate-700" :
    area === "warehouse" ? "bg-teal-50 text-teal-900" : "bg-blue-50 text-blue-800 hover:bg-blue-100";
  return <>
    <button type="button" aria-label="Thông tin của tôi" aria-haspopup="dialog" aria-expanded={!!panel}
      disabled={disabled} onClick={() => setPanel("profile")}
      className={"inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-lg px-3 py-1 text-left " + theme}>
      <UserRound aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span className="min-w-0 max-w-44 sm:max-w-56">
        <span className="flex gap-2">
          <strong className="truncate text-sm">{name}</strong>
          {area === "kds" && <span className="shrink-0 self-center text-xs text-amber-200">{ROLE_LABELS[role]}</span>}
        </span>
        {area === "kds" && <span className="block truncate text-xs text-slate-200">{branch}</span>}
      </span>
      <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
    </button>
    {panel === "profile" && createPortal(<Dialog title="Thông tin của tôi" onClose={close}>
      <div className="my-4 grid gap-3 break-words text-slate-900">
        <div className="grid gap-1 rounded-xl bg-slate-50 p-4">
          <strong>{name}</strong>
          {session.profile?.username && <p>Tài khoản · {session.profile.username}</p>}
          <p>Vai trò · {ROLE_LABELS[role]}</p>
          <p>Gian hàng · {store || "Chưa có tên gian hàng"}</p>
          <p>Chi nhánh · {branch}</p>
          {children}
        </div>
        {role === "MANAGER" && !disabled && <Link to="/device/login" onClick={close}
          className="rounded-lg bg-blue-50 p-3 font-semibold text-blue-800 hover:bg-blue-100">
          Chuyển khu vực làm việc
        </Link>}
        {role !== "OWNER" && !disabled && <Link onClick={close} to={"/device/setup?area=" + area}
          className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-blue-800 hover:bg-blue-50">
          <MonitorCog className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span><strong>Đổi gian hàng trên thiết bị</strong>
            <span className="block text-sm text-slate-600">Cần chủ quán hoặc quản lý phê duyệt.</span>
          </span>
        </Link>}
        <button type="button" disabled={disabled} onClick={() => setPanel("logout")}>
          <LogOut aria-hidden="true" className="h-4 w-4" /> Đăng xuất
        </button>
      </div>
    </Dialog>, document.body)}
    {panel === "logout" && <LogoutConfirmation {...exit} close={close} />}
  </>;
}
