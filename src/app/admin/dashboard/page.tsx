import { TrendingUp, Users, DollarSign, Utensils } from "lucide-react";

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Tổng quan hoạt động kinh doanh</h2>
        <p className="text-sm text-slate-500 mt-1">Dữ liệu được tổng hợp từ các chi nhánh và phân hệ POS/KDS</p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Doanh thu hôm nay</span>
            <DollarSign className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">12.450.000 đ</div>
          <div className="mt-1 flex items-center text-xs text-emerald-600">
            <TrendingUp className="w-3.5 h-3.5 mr-1" /> +15.3% so với hôm qua
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Đơn hàng POS</span>
            <Utensils className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">84 đơn</div>
          <div className="mt-1 text-xs text-slate-500">Đang phục vụ: 12 bàn</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Nhân viên trực ca</span>
            <Users className="w-5 h-5 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">6 nhân sự</div>
          <div className="mt-1 text-xs text-slate-500">4 Thu ngân / 2 Bếp</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Cảnh báo nguyên liệu</span>
            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-rose-100 text-rose-700">Cần nhập</span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">3 mặt hàng</div>
          <div className="mt-1 text-xs text-rose-600">Sữa tươi, Trà đen chạm ngưỡng an toàn</div>
        </div>
      </div>
    </div>
  );
}
