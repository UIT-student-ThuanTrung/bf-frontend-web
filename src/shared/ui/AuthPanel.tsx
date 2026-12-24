import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { MessageBox } from "./MessageBox";

export function AuthPanel({ title, children, device = false, staff = false, notice = "" }: { title: string; children: ReactNode; device?: boolean; staff?: boolean; notice?: string }) {
  return (
    <main
      className={`cp4-screen cp4-auth${device ? " cp4-device" : ""}${staff ? " cp4-staff" : ""} bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/70`}
    >
      <section className="cp4-card space-y-5 shadow-xl shadow-slate-900/5">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <Link
            to="/"
            className="!min-h-0 !justify-start !px-0 !py-1 !text-sm !font-medium !text-slate-500 hover:!text-blue-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Trang chủ
          </Link>
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold tracking-wide text-blue-700">
            BF POS
          </span>
        </div>
        <h1 className="!m-0 !text-2xl !font-bold !text-slate-900">{title}</h1>
        {notice && <MessageBox>{notice}</MessageBox>}
        <div className="space-y-4">{children}</div>
      </section>
    </main>
  );
}

export function Feedback({ message, success = false, id }: { message: string; success?: boolean; id?: string }) {
  return message ? <MessageBox id={id} tone={success ? "success" : "error"}>{message}</MessageBox> : null;
}
