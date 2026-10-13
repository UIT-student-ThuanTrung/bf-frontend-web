import React from "react";
import Link from "next/link";
import { Tablet, Home, Clock, Wifi } from "lucide-react";

export default function PosLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 overflow-hidden select-none">
      {/* POS Top Bar */}
      <header className="h-14 bg-emerald-700 text-white px-4 flex items-center justify-between shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded bg-emerald-800 flex items-center justify-center font-bold text-white">
            <Tablet className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-none">Web POS & Tablet</h1>
            <span className="text-[10px] text-emerald-200">Giao diện Bán hàng Cảm ứng</span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 text-emerald-100">
            <Wifi className="w-3.5 h-3.5 text-emerald-300" />
            <span>STOMP Real-time: Đã kết nối</span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-100">
            <Clock className="w-3.5 h-3.5" />
            <span>Ca 1 (Thu ngân: Trần Thị B)</span>
          </div>
          <Link
            href="/"
            className="flex items-center gap-1 bg-emerald-800 hover:bg-emerald-900 px-2.5 py-1.5 rounded transition-colors"
          >
            <Home className="w-3.5 h-3.5" /> Thoát
          </Link>
        </div>
      </header>

      {/* POS Content */}
      <main className="flex-1 min-h-0">{children}</main>
    </div>
  );
}
