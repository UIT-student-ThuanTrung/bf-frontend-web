import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 text-slate-700">
      <p className="text-sm font-semibold text-slate-500">404</p>
      <h1 className="text-2xl font-bold text-slate-900">Không tìm thấy trang</h1>
      <Link to="/" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
        Quay lại trang chủ
      </Link>
    </div>
  );
}
