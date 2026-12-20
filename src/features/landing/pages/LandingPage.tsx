import { Link } from "react-router";
import { LayoutDashboard, Tablet, UtensilsCrossed, ArrowRight } from "lucide-react";
import { deviceLoginPath } from "@/shared/auth/roles";

export function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="border-b bg-white border-slate-200">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-lg">
              BF
            </div>
            <span className="font-semibold text-slate-900 tracking-tight">BF F&amp;B</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-2 rounded-md hover:bg-slate-100 transition-colors"
            >
              Đăng nhập
            </Link>
            <Link
              to="/register"
              className="text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-md shadow-sm transition-colors"
            >
              Đăng ký cửa hàng
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
        <div className="mx-auto mb-10 max-w-3xl text-center sm:mb-16">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-5xl">
            Quản lý quán ăn và đồ uống
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            Bán hàng tại quầy, gửi món xuống bếp và theo dõi doanh thu.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div>
              <div className="h-12 w-12 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <LayoutDashboard className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Web Admin</h2>
              <p className="text-sm text-slate-600 mb-4">
                Dành cho Chủ cửa hàng (OWNER) và Quản lý: cấu hình thực đơn, định lượng công thức (BOM), quản lý nhân viên và báo cáo doanh thu AI.
              </p>
            </div>
            <Link to="/admin/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700">
              Vào trang Admin <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div>
              <div className="h-12 w-12 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <Tablet className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Web POS &amp; Tablet</h2>
              <p className="text-sm text-slate-600 mb-4">
                Dành cho Thu ngân và Phục vụ: sơ đồ bàn, gọi món cảm ứng và thanh toán VietQR. Thiết bị cần thiết lập gian hàng một lần.
              </p>
            </div>
            <Link to={deviceLoginPath("pos")} className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 hover:text-emerald-700">
              Mở quầy POS <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
            <div>
              <div className="h-12 w-12 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Kitchen Display (KDS)</h2>
              <p className="text-sm text-slate-600 mb-4">
                Dành cho Nhân viên Bếp / Bar: nhận order, cập nhật tiến độ bằng một chạm và báo hết món.
              </p>
            </div>
            <Link to={deviceLoginPath("kds")} className="inline-flex items-center gap-2 text-sm font-semibold text-amber-600 hover:text-amber-700">
              Mở màn hình Bếp <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500">
          Đề tài: Xây dựng hệ thống Microservices phục vụ hộ kinh doanh (F&amp;B) • React + Vite SPA
        </div>
      </footer>
    </div>
  );
}
