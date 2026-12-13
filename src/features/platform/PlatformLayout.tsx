import { useState } from "react";
import { Link, Outlet } from "react-router";
import { useLogout } from "@/shared/auth/useLogout";
export function PlatformLayout() {
  const [open, setOpen] = useState(false); const { logout, pending: loggingOut } = useLogout("/platform/login");
  return <div className="cp4-screen cp4-frame"><aside className="cp4-nav" data-open={open}><strong>BF Portal</strong><button className="cp4-menu" aria-expanded={open} aria-controls="platform-nav" onClick={() => setOpen(v => !v)}>Điều hướng</button><nav id="platform-nav"><Link to="/platform/tenants">Gian hàng</Link><Link to="/platform/audit">Nhật ký kiểm toán</Link></nav></aside><main className="cp4-main"><header className="cp4-header"><span>Quản trị nền tảng · SUPER_ADMIN</span><button disabled={loggingOut} onClick={() => void logout()}>{loggingOut ? "Đang đăng xuất…" : "Đăng xuất"}</button></header><Outlet /></main></div>;
}
