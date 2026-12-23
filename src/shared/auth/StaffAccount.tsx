import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { AlertTriangle, ArrowLeftRight, ChevronDown, ChevronRight, LogOut, MonitorCog, UserRound } from "lucide-react";
import { Dialog } from "@/shared/ui/Dialog";
import { ROLE_LABELS } from "./roles";
import { useSession } from "./useSession";

type Exit = { logout: () => Promise<void>; loggingOut: boolean; disabled?: boolean };

export function LogoutConfirmation({ logout, loggingOut, disabled, close }: Exit & { close: () => void }) {
  const session = useSession();
  if (!session) return null;
  const name = session.profile?.fullName?.trim() || session.profile?.username || ROLE_LABELS[session.claims.role];
  const store = session.tenantName || session.profile?.tenantName;
  return createPortal(
    <Dialog title="Xác nhận đăng xuất?" busy={loggingOut} onClose={close} hideCloseButton className="!max-w-md">
      <div className="mt-4 grid gap-4 break-words text-sm text-slate-700">
        <p className="leading-relaxed">
          Bạn sẽ đăng xuất khỏi tài khoản <strong className="text-slate-900">{name}</strong>. Thiết bị vẫn giữ gian hàng
          {store ? <strong className="text-slate-900"> {store}</strong> : ""} để nhân viên khác đăng nhập.
        </p>
        {session.claims.role === "CASHIER" && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <p className="m-0">Đăng xuất không chốt ca. Nếu bàn giao két, hãy kiểm đếm và chốt ca trước.</p>
          </div>
        )}
        <div className="mt-1 flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={loggingOut}
            onClick={close}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            Ở lại
          </button>
          <button
            type="button"
            disabled={disabled || loggingOut}
            onClick={() => void logout()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg !border-0 !bg-rose-600 px-4 text-sm font-semibold !text-white shadow-sm transition-colors hover:!bg-rose-700 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {loggingOut ? "Đang đăng xuất…" : "Xác nhận đăng xuất"}
          </button>
        </div>
      </div>
    </Dialog>,
    document.body,
  );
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
  const theme =
    area === "kds"
      ? "bg-slate-800 text-white hover:bg-slate-700"
      : area === "warehouse"
        ? "bg-teal-50 text-teal-900"
        : "bg-blue-50 text-blue-800 hover:bg-blue-100";
  return (
    <>
      <button
        type="button"
        aria-label="Thông tin của tôi"
        aria-haspopup="dialog"
        aria-expanded={!!panel}
        disabled={disabled}
        onClick={() => setPanel("profile")}
        className={"inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-lg px-3 py-1 text-left " + theme}
      >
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
      {panel === "profile" &&
        createPortal(
          <Dialog title="Thông tin của tôi" onClose={close} className="!max-w-md">
            <div className="mt-4 grid gap-3 break-words text-slate-900">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-4">
                <div className="flex items-center gap-3 border-b border-slate-200/70 pb-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <UserRound className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <strong className="block truncate text-base font-bold text-slate-900">{name}</strong>
                    <span className="mt-0.5 inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-200">
                      {ROLE_LABELS[role]}
                    </span>
                  </div>
                </div>
                <div className="mt-3 divide-y divide-slate-200/70 text-sm text-slate-700">
                  {session.profile?.username && (
                    <p className="m-0 py-1.5">Tài khoản · {session.profile.username}</p>
                  )}
                  <p className="m-0 py-1.5">Vai trò · {ROLE_LABELS[role]}</p>
                  <p className="m-0 py-1.5">Gian hàng · {store || "Chưa có tên gian hàng"}</p>
                  <p className="m-0 py-1.5">Chi nhánh · {branch}</p>
                  {children && <div className="pt-2 text-xs text-slate-600">{children}</div>}
                </div>
              </div>

              {role === "MANAGER" && !disabled && (
                <Link
                  to="/device/login"
                  onClick={close}
                  className="flex w-full items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-3 text-left transition-colors hover:bg-blue-100/80"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-blue-700 shadow-sm">
                    <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold text-blue-900">Chuyển khu vực làm việc</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-blue-500" aria-hidden="true" />
                </Link>
              )}

              {role !== "OWNER" && !disabled && (
                <Link
                  onClick={close}
                  to={"/device/setup?area=" + area}
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left transition-colors hover:border-blue-200 hover:bg-blue-50/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <MonitorCog className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm font-semibold text-slate-900">Đổi gian hàng trên thiết bị</strong>
                    <span className="block text-xs text-slate-500">Cần chủ quán hoặc quản lý phê duyệt.</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </Link>
              )}

              <button
                type="button"
                disabled={disabled}
                onClick={() => setPanel("logout")}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 !bg-rose-50 px-4 text-sm font-semibold !text-rose-700 transition-colors hover:!bg-rose-100 disabled:opacity-50"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                Đăng xuất
              </button>
            </div>
          </Dialog>,
          document.body,
        )}
      {panel === "logout" && <LogoutConfirmation {...exit} close={close} />}
    </>
  );
}
