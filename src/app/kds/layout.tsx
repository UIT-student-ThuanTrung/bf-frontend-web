import React from "react";
import Link from "next/link";
import { UtensilsCrossed, Home, Volume2, Wifi } from "lucide-react";

export default function KdsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* KDS Top Bar */}
      <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded bg-amber-600 flex items-center justify-center font-bold text-white">
            <UtensilsCrossed className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-none text-slate-100">KDS Bếp / Pha Chế</h1>
            <span className="text-[10px] text-amber-400">Kitchen Display System (KITCHEN)</span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <Wifi className="w-3.5 h-3.5" />
            <span>WebSocket Live</span>
          </div>
          <button className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 rounded text-slate-300">
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Chuông thông báo: Bật</span>
          </button>
          <Link
            href="/"
            className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 rounded text-slate-300 transition-colors"
          >
            <Home className="w-3.5 h-3.5" /> Thoát
          </Link>
        </div>
      </header>

      {/* KDS Content */}
      <main className="flex-1 min-h-0">{children}</main>
    </div>
  );
}
