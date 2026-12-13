import type { ReactNode } from "react";
import { Link } from "react-router";
export function AuthPanel({ title, children, device = false, staff = false, notice = "" }: { title: string; children: ReactNode; device?: boolean; staff?: boolean; notice?: string }) {
  return <main className={`cp4-screen cp4-auth${device ? " cp4-device" : ""}${staff ? " cp4-staff" : ""}`}><section className="cp4-card"><Link to="/">Trang chủ</Link><h1>{title}</h1>{notice && <p role="status">{notice}</p>}{children}</section></main>;
}
export function Feedback({ message, success = false, id }: { message: string; success?: boolean; id?: string }) { return message ? <p id={id} className={success ? "cp4-success" : "cp4-error"} role={success ? "status" : "alert"}>{message}</p> : null; }
