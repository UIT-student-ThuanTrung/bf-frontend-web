import { TrendingUp, Users, DollarSign, Utensils } from "lucide-react";
import { formatVnd } from "@/shared/lib/format";
import { dashboardStats } from "@/mocks/dashboard";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiClient, ApiError } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch, getSessionSignal } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { branchShifts } from "@/features/pos/api/shift";
import { getTableOverview } from "@/features/tables/api/table-api";
import { DashboardCharts } from "../components/DashboardCharts";
import { sales, sum } from "./sales";

const digest = "/api/v1/cashbook/owner-digest";
const schedule = z.object({ daily: z.boolean(), alerts: z.boolean(), time: z.string() }) satisfies z.ZodType<components["schemas"]["Cashflow_Schedule"]>;

export function DashboardPage() {
  const claims = useSession()?.claims;
  if (claims?.role !== "OWNER") return <IllustrativeDashboard />;
  if (!claims.branchId) return <p>Chọn chi nhánh để xem tổng quan.</p>;
  return <Today key={getSessionEpoch()} tenant={claims.tenantId} branch={claims.branchId} />;
}

function Today({ tenant, branch }: { tenant: string; branch: string }) {
  const epoch = getSessionEpoch();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const notified = useRef("");
  const settings = useQuery({
    queryKey: ["owner-digest", epoch, tenant, branch], retry: false, gcTime: 0,
    queryFn: async ({signal}) => schedule.parse(await apiClient(digest, { signal, cache: "no-store" })),
  });
  const query = useQuery({
    queryKey: ["owner-today", epoch, tenant, branch], retry: false, gcTime: 0,
    refetchInterval: 30000, refetchIntervalInBackground: true,
    queryFn: async ({signal}) => {
      const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
      const [rows, tables, shifts] = await Promise.all([
        sales({ from: today, to: today }, signal), getTableOverview(branch), branchShifts(signal),
      ]);
      if (tables.tenantId !== tenant || tables.branchId !== branch) throw new ApiError("Sai phạm vi bàn.", 403);
      const count = (key: string) => rows.reduce((n,r) => n + (r.dimension === key ? r.units : 0), 0);
      const cancelled = count("CANCEL");
      const variance = shifts.some(({statement: s}) => s && Math.abs(Number(s.variance)) >= 500000 &&
        new Date(Date.parse(s.countedAt) + 7 * 3600000).toISOString().slice(0,10) === today);
      const alerts = [cancelled >= 5 && "Đã hủy từ 5 món hôm nay", variance && "Chênh lệch két từ 500.000 đồng"]
        .filter(Boolean).join(" · ");
      return { today, revenue: sum(rows,"DAY") - sum(rows,"REFUND"), orders: count("DAY"),
        tables: tables.occupiedCount + tables.billingCount, alerts,
        rows, tableCounts: {
          availableCount: tables.availableCount,
          occupiedCount: tables.occupiedCount,
          billingCount: tables.billingCount,
          reservedCount: tables.reservedCount,
        },
        pending: shifts.some(s => ["OPEN","VARIANCE_REVIEW"].includes(s.status)) };
    },
  });
  const data = query.data;
  const config = settings.data;
  useEffect(() => {
    if (!config?.alerts || !data?.alerts || query.isError || epoch !== getSessionEpoch()) return;
    const key = data.today + data.alerts;
    if (notified.current === key || !("Notification" in window) || Notification.permission !== "granted") return;
    try {
      new Notification("Cảnh báo tại chi nhánh", {body: data.alerts});
      notified.current = key;
    } catch { /* The same warning remains visible in the dashboard. */ }
  }, [config, data, epoch, query.isError]);
  async function save(form: FormData) {
    setSaving(true);
    setMessage("");
    try {
      const alerts = form.has("alerts");
      if (alerts && "Notification" in window && Notification.permission === "default")
        await Notification.requestPermission();
      if (epoch !== getSessionEpoch()) return;
      schedule.parse(await apiClient(digest, { method: "POST", signal: getSessionSignal(),
        body: { daily: form.has("daily"), alerts, time: form.get("time") } }));
      await settings.refetch();
      setMessage("Đã lưu lịch báo cáo.");
    } catch { setMessage("Không lưu được lịch. Vui lòng thử lại."); }
    finally { setSaving(false); }
  }
  return <section className="cp4-screen space-y-5">
    <h1 className="text-2xl font-bold">Tổng quan hôm nay</h1>
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      !data ? <p role="status">Đang tải tổng quan…</p> : <>
        <dl className="grid gap-4 sm:grid-cols-3">
          {[
            { title: "Doanh thu sau hoàn", value: formatVnd(data.revenue), Icon: TrendingUp, color: "bg-blue-50 text-blue-700" },
            { title: "Đơn đã thanh toán", value: data.orders, Icon: DollarSign, color: "bg-emerald-50 text-emerald-700" },
            { title: "Bàn đang mở", value: data.tables, Icon: Utensils, color: "bg-violet-50 text-violet-700" },
          ].map(({ title, value, Icon, color }) => (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm" key={title}>
              <div>
                <dt className="text-sm font-medium text-slate-600">{title}</dt>
                <dd className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value}</dd>
              </div>
              <span aria-hidden="true" className={`rounded-lg p-2.5 ${color}`}><Icon className="h-5 w-5" /></span>
            </div>
          ))}
        </dl>
        <DashboardCharts rows={data.rows} counts={data.tableCounts} />
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm">
          <span className="font-medium text-slate-800">{data.pending ? "Chưa chốt hết ca" : "Không có ca đang mở"}</span>
          <span className="text-slate-600">Cập nhật mỗi 30 giây</span>
        </div>
        {config?.alerts && data.alerts && <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{data.alerts}</p>}
      </>}
    {config ? <form className="rounded-xl border border-slate-200 bg-white p-5" key={JSON.stringify(config)} onSubmit={e => {
      e.preventDefault();
      void save(new FormData(e.currentTarget));
    }}>
      <h2 className="text-lg font-semibold">Báo cáo cuối ngày</h2>
      <p>Thư thử nghiệm theo giờ Việt Nam. Lịch có hiệu lực đến khi dịch vụ khởi động lại.</p>
      <p>Cảnh báo hủy món qua trình duyệt khi trang này mở. Cảnh báo lệch két và báo cáo qua hộp thư thử nghiệm.</p>
      <fieldset className="cp4-actions" disabled={saving}>
        <label><input name="daily" type="checkbox" defaultChecked={config.daily} /> Nhận báo cáo</label>
        <label>Giờ gửi<input name="time" type="time" required defaultValue={config.time} /></label>
        <label><input name="alerts" type="checkbox" defaultChecked={config.alerts} /> Nhận cảnh báo</label>
        <button>Lưu lịch</button>
      </fieldset>
      <p role="status">{message}</p>
    </form> : settings.isError && <p className="text-sm text-slate-600">Chưa kết nối hộp thư thử nghiệm.</p>}
  </section>;
}

function IllustrativeDashboard() {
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
