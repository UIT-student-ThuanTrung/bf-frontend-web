import { TrendingUp, Users, DollarSign, Utensils } from "lucide-react";
import { formatVnd } from "@/shared/lib/format";
import { dashboardStats } from "@/mocks/dashboard";

export function DashboardPage() {
  const stats = dashboardStats;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Tổng quan hoạt động kinh doanh</h2>
        <p className="text-sm text-slate-500 mt-1">Số liệu minh họa, chưa lấy từ backend</p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Doanh thu hôm nay</span>
            <DollarSign className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{formatVnd(stats.revenueToday)}</div>
          <div className="mt-1 flex items-center text-xs text-emerald-600">
            <TrendingUp className="w-3.5 h-3.5 mr-1" /> +{stats.revenueChangePct}% so với hôm qua
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Đơn hàng POS</span>
            <Utensils className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.posOrders} đơn</div>
          <div className="mt-1 text-xs text-slate-500">Đang phục vụ: {stats.tablesServing} bàn</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Nhân viên trực ca</span>
            <Users className="w-5 h-5 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.staffOnShift} nhân sự</div>
          <div className="mt-1 text-xs text-slate-500">
            {stats.cashiersOnShift} Thu ngân / {stats.kitchenOnShift} Bếp
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Cảnh báo nguyên liệu</span>
            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-rose-100 text-rose-700">Cần nhập</span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats.lowStockItems.length} mặt hàng</div>
          <div className="mt-1 text-xs text-rose-600">{stats.lowStockItems.join(", ")} chạm ngưỡng an toàn</div>
        </div>
      </div>
    </div>
  );
}
