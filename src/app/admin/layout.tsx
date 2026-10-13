import React from "react";
import Link from "next/link";
import { LayoutDashboard, Utensils, BookOpen, Users, Receipt, Bot, LogOut } from "lucide-react";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col justify-between shrink-0">
        <div>
          <div className="h-16 flex items-center px-6 border-b border-slate-800 gap-2">
            <div className="h-8 w-8 rounded bg-indigo-500 flex items-center justify-center font-bold text-white text-sm">
              BF
            </div>
            <span className="font-semibold text-sm tracking-wide">Quản Trị (OWNER)</span>
          </div>

          <nav className="p-4 space-y-1">
            <Link
              href="/admin/dashboard"
              className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white"
            >
              <LayoutDashboard className="w-4 h-4" /> Tổng quan
            </Link>
            <Link
              href="/admin/menu"
              className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <Utensils className="w-4 h-4" /> Thực đơn & Nhóm món
            </Link>
            <Link
              href="/admin/recipes"
              className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <BookOpen className="w-4 h-4" /> Định lượng (BOM)
            </Link>
            <Link
              href="/admin/employees"
              className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <Users className="w-4 h-4" /> Nhân viên & Phân quyền
            </Link>
            <Link
              href="/admin/cashflow"
              className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <Receipt className="w-4 h-4" /> Sổ quỹ (Thu / Chi)
            </Link>
            <Link
              href="/admin/ai-reports"
              className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <Bot className="w-4 h-4" /> Báo cáo thông minh (AI)
            </Link>
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800">
          <Link
            href="/"
            className="flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" /> Về trang chủ
          </Link>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between">
          <h1 className="text-base font-semibold text-slate-800">Cổng Quản Trị Hệ Thống</h1>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
              Role: OWNER
            </span>
          </div>
        </header>
        <main className="p-8 flex-1">{children}</main>
      </div>
    </div>
  );
}
