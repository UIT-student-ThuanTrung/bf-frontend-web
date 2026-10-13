import Link from "next/link";
import { LayoutDashboard, Tablet, UtensilsCrossed, ShieldCheck, ArrowRight } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* Header */}
      <header className="border-b bg-white border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-lg">
              BF
            </div>
            <span className="font-semibold text-lg text-slate-900 tracking-tight">
              Business Platform F&B
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-2 rounded-md hover:bg-slate-100 transition-colors"
            >
              Đăng nhập
            </Link>
            <Link
              href="/register"
              className="text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-md shadow-sm transition-colors"
            >
              Đăng ký Tenant
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 flex-1 flex flex-col justify-center">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 mb-4">
            <ShieldCheck className="w-3.5 h-3.5" /> Kiến trúc Microservices & Multi-tenancy
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Nền tảng Quản lý & Vận hành Chuyên biệt cho Hộ kinh doanh F&B
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            Tích hợp toàn diện bán hàng tại quầy (Touch POS), điều phối bếp thời gian thực (KDS), và quản trị doanh nghiệp với hỗ trợ từ AI.
          </p>
        </div>

        {/* Feature Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full">
          {/* Web Admin Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div>
              <div className="h-12 w-12 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <LayoutDashboard className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Web Admin</h2>
              <p className="text-sm text-slate-600 mb-4">
                Dành cho Chủ cửa hàng (OWNER): Cấu hình thực đơn, định lượng công thức (BOM), quản lý nhân viên và báo cáo doanh thu AI.
              </p>
            </div>
            <Link
              href="/admin/dashboard"
              className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Vào trang Admin <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Web POS Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div>
              <div className="h-12 w-12 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <Tablet className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Web POS & Tablet</h2>
              <p className="text-sm text-slate-600 mb-4">
                Dành cho Thu ngân & Phục vụ (CASHIER): Sơ đồ bàn real-time qua WebSocket, gọi món cảm ứng, tạo mã VietQR động gạch nợ tự động.
              </p>
            </div>
            <Link
              href="/pos/tables"
              className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 hover:text-emerald-700"
            >
              Mở quầy POS <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Kitchen Display System Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div>
              <div className="h-12 w-12 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Kitchen Display (KDS)</h2>
              <p className="text-sm text-slate-600 mb-4">
                Dành cho Nhân viên Bếp / Bar (KITCHEN): Màn hình nhận order thời gian thực, cập nhật tiến độ 1 chạm, báo hết món tức thì.
              </p>
            </div>
            <Link
              href="/kds/kitchen"
              className="inline-flex items-center gap-2 text-sm font-semibold text-amber-600 hover:text-amber-700"
            >
              Mở màn hình Bếp <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500">
          Đề tài: Xây dựng hệ thống Microservices phục vụ hộ kinh doanh (F&B) • Next.js 14 LTS App Router
        </div>
      </footer>
    </div>
  );
}
