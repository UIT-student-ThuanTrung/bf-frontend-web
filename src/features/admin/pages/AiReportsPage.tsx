import { useState } from "react";
import { Link } from "react-router";

interface VarianceRow {
  code: string;
  name: string;
  unit: string;
  theoretical: number;
  actual: number;
  variancePct: number;
  estimatedLossVnd: number;
  severity: "high" | "medium" | "ok";
}

const PREVIEW_VARIANCE_7D: VarianceRow[] = [
  { code: "BO-TAI", name: "Thịt bò tái (thăn nội)", unit: "kg", theoretical: 28.4, actual: 31.2, variancePct: 9.86, estimatedLossVnd: 924000, severity: "high" },
  { code: "BANH-PHO", name: "Bánh phở tươi", unit: "kg", theoretical: 64.0, actual: 67.5, variancePct: 5.47, estimatedLossVnd: 105000, severity: "medium" },
  { code: "SUA-DAC", name: "Sữa đặc có đường", unit: "lon", theoretical: 42.0, actual: 45.0, variancePct: 7.14, estimatedLossVnd: 84000, severity: "medium" },
  { code: "BO-NAM", name: "Thịt bò nạm chín", unit: "kg", theoretical: 21.0, actual: 21.4, variancePct: 1.9, estimatedLossVnd: 112000, severity: "ok" },
  { code: "TRA-DEN", name: "Trà đen pha chế", unit: "kg", theoretical: 4.5, actual: 4.55, variancePct: 1.11, estimatedLossVnd: 18000, severity: "ok" },
];

const PREVIEW_VARIANCE_30D: VarianceRow[] = [
  { code: "BO-TAI", name: "Thịt bò tái (thăn nội)", unit: "kg", theoretical: 118.5, actual: 128.4, variancePct: 8.35, estimatedLossVnd: 3267000, severity: "high" },
  { code: "BANH-PHO", name: "Bánh phở tươi", unit: "kg", theoretical: 265.0, actual: 278.5, variancePct: 5.09, estimatedLossVnd: 405000, severity: "medium" },
  { code: "SUA-DAC", name: "Sữa đặc có đường", unit: "lon", theoretical: 176.0, actual: 186.0, variancePct: 5.68, estimatedLossVnd: 280000, severity: "medium" },
  { code: "BO-NAM", name: "Thịt bò nạm chín", unit: "kg", theoretical: 88.0, actual: 89.6, variancePct: 1.82, estimatedLossVnd: 448000, severity: "ok" },
  { code: "TRA-DEN", name: "Trà đen pha chế", unit: "kg", theoretical: 18.2, actual: 18.5, variancePct: 1.65, estimatedLossVnd: 108000, severity: "ok" },
];

const RECOMMENDATIONS = [
  {
    id: "rec-1",
    level: "Ưu tiên cao",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
    title: "Kiểm soát hao hụt Thị bò tái (+9.86% so với định lượng)",
    detail: "Lượng tiêu hao thực tế vượt định lượng lý thuyết ở ca tối cuối tuần. Nên cân kiểm tra lại muỗng định lượng tô đặc biệt và cập nhật % hao hụt sơ chế.",
    actionLabel: "Mở Định lượng",
    actionTo: "/admin/recipes",
  },
  {
    id: "rec-2",
    level: "Cảnh báo kho",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    title: "Đề xuất đặt thêm Bánh phở tươi & Sữa đặc trước cao điểm",
    detail: "Tốc độ tiêu thụ 3 ngày gần nhất tăng 18%. Nên tạo phiếu nhập hoặc kiểm kê nhanh đầu ca sáng để tránh tồn âm QĐ-04.",
    actionLabel: "Xem Tồn kho",
    actionTo: "/admin/stock",
  },
  {
    id: "rec-3",
    level: "Tối ưu dữ liệu",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    title: "Hoàn thiện định lượng cho 8% món bán thêm còn thiếu",
    detail: "Một số topping mới chưa có phiên bản công thức hiệu lực, làm giảm độ chính xác dự báo chi phí nguyên liệu.",
    actionLabel: "Danh mục nguyên liệu",
    actionTo: "/admin/ingredients",
  },
];

function formatVnd(value: number) {
  return value.toLocaleString("vi-VN") + " ₫";
}

export function AiReportsPage() {
  const [period, setPeriod] = useState<"7d" | "30d">("7d");
  const rows = period === "7d" ? PREVIEW_VARIANCE_7D : PREVIEW_VARIANCE_30D;
  const totalLoss = rows.reduce((sum, row) => sum + row.estimatedLossVnd, 0);
  const avgVariance = (rows.reduce((sum, row) => sum + row.variancePct, 0) / rows.length).toFixed(2);
  const alertCount = rows.filter(row => row.severity !== "ok").length;

  return (
    <section className="space-y-6" aria-label="Báo cáo AI và phân tích thất thoát">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">Báo cáo AI &amp; Dự báo thất thoát</h1>
            <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              AI Insights · Bản xem trước
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Đối soát tiêu hao lý thuyết từ định lượng POS với kiểm kê thực tế và gợi ý hành động tối ưu giá vốn.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm gap-1">
          <button
            type="button"
            onClick={() => setPeriod("7d")}
            className={period === "7d"
              ? "rounded-lg bg-[#0070F4] px-3.5 py-1.5 text-sm font-semibold text-white"
              : "rounded-lg px-3.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"}
          >
            7 ngày qua
          </button>
          <button
            type="button"
            onClick={() => setPeriod("30d")}
            className={period === "30d"
              ? "rounded-lg bg-[#0070F4] px-3.5 py-1.5 text-sm font-semibold text-white"
              : "rounded-lg px-3.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"}
          >
            30 ngày qua
          </button>
        </div>
      </header>

      <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm text-blue-900">
        <strong>Lưu ý:</strong> Màn hình đang hiển thị số liệu mô phỏng theo thiết kế Figma <code className="rounded bg-white px-1.5 py-0.5 text-xs font-semibold">WEB-08</code>; sẽ tự động đồng bộ dữ liệu thật khi kết nối dịch vụ AI Analytics ở backend.
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Chênh lệch định lượng TB</p>
          <p className="mt-2 text-2xl font-bold text-[#0070F4] tabular-nums">{avgVariance}%</p>
          <p className="mt-1 text-xs text-slate-500">Ngưỡng mục tiêu: &lt; 3.0%</p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50/40 p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-red-700">Ước tính giá trị thất thoát</p>
          <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">{formatVnd(totalLoss)}</p>
          <p className="mt-1 text-xs text-red-600">Kỳ {period === "7d" ? "7 ngày" : "30 ngày"} gần nhất</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Nguyên liệu cần lưu ý</p>
          <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">{alertCount} mã</p>
          <p className="mt-1 text-xs text-amber-700">Vượt ngưỡng chênh lệch cho phép</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Độ phủ công thức định lượng</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">92%</p>
          <p className="mt-1 text-xs text-emerald-700">Đủ điều kiện tính giá vốn tự động</p>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Khuyến nghị hành động ưu tiên</h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {RECOMMENDATIONS.map(item => (
            <article key={item.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm gap-4">
              <div className="space-y-2.5">
                <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.badgeClass}`}>
                  {item.level}
                </span>
                <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.detail}</p>
              </div>
              <div>
                <Link
                  to={item.actionTo}
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  {item.actionLabel} →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Đối soát Lý thuyết vs Thực tế ({period === "7d" ? "7 ngày" : "30 ngày"})</h2>
            <p className="text-xs text-slate-500">So sánh xuất kho tự động theo đơn hàng POS với số lượng tiêu hao kiểm kê.</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Nguyên liệu</th>
                <th className="px-5 py-3 font-semibold text-right">Lý thuyết (POS)</th>
                <th className="px-5 py-3 font-semibold text-right">Thực tế (Kho)</th>
                <th className="px-5 py-3 font-semibold text-right">% Chênh lệch</th>
                <th className="px-5 py-3 font-semibold text-right">Ước tính lệch</th>
                <th className="px-5 py-3 font-semibold">Đánh giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(row => (
                <tr key={row.code} className={row.severity === "high" ? "bg-red-50/40" : "hover:bg-slate-50"}>
                  <td className="px-5 py-3.5">
                    <strong className="text-slate-900">{row.name}</strong>
                    <div className="mt-0.5">
                      <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{row.code}</code>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums text-slate-700">{row.theoretical} {row.unit}</td>
                  <td className="px-5 py-3.5 text-right tabular-nums font-semibold text-slate-900">{row.actual} {row.unit}</td>
                  <td className="px-5 py-3.5 text-right tabular-nums font-semibold">
                    <span className={row.severity === "high" ? "text-red-700" : row.severity === "medium" ? "text-amber-700" : "text-emerald-700"}>
                      +{row.variancePct.toFixed(2)}%
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right tabular-nums font-semibold text-slate-900">{formatVnd(row.estimatedLossVnd)}</td>
                  <td className="px-5 py-3.5">
                    <span className={row.severity === "high"
                      ? "inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 border border-red-200"
                      : row.severity === "medium"
                        ? "inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200"
                        : "inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"}
                    >
                      {row.severity === "high" ? "Cần kiểm tra ngay" : row.severity === "medium" ? "Theo dõi sát" : "Trong ngưỡng"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
