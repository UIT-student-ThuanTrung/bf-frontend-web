import { MessageBox } from "@/shared/ui/MessageBox";
import { Clock, Receipt, TrendingUp, Utensils } from "lucide-react";
import { formatVnd } from "@/shared/lib/format";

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
import { StatisticalAlerts } from "./StatisticalAlerts";
import { sales, sum } from "./sales";

const digest = "/api/v1/cashbook/owner-digest";
const schedule = z.object({ daily: z.boolean(), alerts: z.boolean(), time: z.string() }) satisfies z.ZodType<components["schemas"]["Cashflow_Schedule"]>;

export function DashboardPage() {
  const claims = useSession()?.claims;
  if (!claims?.branchId) return <p>Chọn chi nhánh để xem tổng quan.</p>;
  return <Today key={getSessionEpoch()} tenant={claims.tenantId} branch={claims.branchId} owner={claims.role === "OWNER"} />;
}

function Today({ tenant, branch, owner }: { tenant: string; branch: string; owner: boolean }) {
  const epoch = getSessionEpoch();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const notified = useRef("");
  const settings = useQuery({
    queryKey: ["owner-digest", epoch, tenant, branch], enabled: owner, retry: false, gcTime: 0,
    queryFn: async ({signal}) => schedule.parse(await apiClient(digest, { signal, cache: "no-store" })),
  });
  const query = useQuery({
    queryKey: ["dashboard-today", epoch, tenant, branch, owner], retry: false, gcTime: 0,
    refetchInterval: 30000, refetchIntervalInBackground: true,
    queryFn: async ({signal}) => {
      const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
      const [rows, tables, shifts] = await Promise.all([
        owner ? sales({ from: today, to: today }, signal) : Promise.resolve([]), getTableOverview(branch), branchShifts(signal),
      ]);
      if (tables.tenantId !== tenant || tables.branchId !== branch) throw new ApiError("Sai phạm vi bàn.", 403);
      const count = (key: string) => rows.reduce((n,r) => n + (r.dimension === key ? r.units : 0), 0);
      const cancelled = count("CANCEL");
      const variance = shifts.some(({statement: s}) => s && Math.abs(Number(s.variance)) >= 500000 &&
        new Date(Date.parse(s.countedAt) + 7 * 3600000).toISOString().slice(0,10) === today);
      const alerts = [cancelled >= 5 && "Đã hủy từ 5 món hôm nay", variance && "Chênh lệch két từ 500.000 đồng"]
        .filter(Boolean).join(" · ");
      return { today, shifts, revenue: sum(rows,"DAY") - sum(rows,"REFUND"), orders: count("DAY"),
        tables: tables.occupiedCount + tables.billingCount, alerts,
        rows, tableCounts: {
          availableCount: tables.availableCount,
          occupiedCount: tables.occupiedCount,
          billingCount: tables.billingCount,
          reservedCount: tables.reservedCount,
        },
        openShifts: shifts.filter(s => s.status === "OPEN").length,
        reviewShifts: shifts.filter(s => s.status === "VARIANCE_REVIEW").length };
    },
  });
  const data = query.data;
  const config = settings.isError ? undefined : settings.data;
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
        <dl className={`grid gap-4 ${owner ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {[
            ...(owner ? [
              { title: "Doanh thu sau hoàn", value: formatVnd(data.revenue), detail: "Đã trừ các khoản hoàn tiền", Icon: TrendingUp, color: "bg-blue-100 text-blue-800", surface: "border-blue-200 bg-blue-50" },
              { title: "Đơn đã thanh toán", value: data.orders, detail: "Trong ngày kinh doanh", Icon: Receipt, color: "bg-emerald-50 text-emerald-700", surface: "border-slate-200 bg-white" },
            ] : [{ title: "Ca đang mở", value: data.openShifts, detail: `${data.reviewShifts} ca chờ duyệt lệch`, Icon: Clock, color: "bg-blue-100 text-blue-800", surface: "border-blue-200 bg-blue-50" }]),
            { title: "Bàn đang mở", value: data.tables, detail: `${data.tableCounts.occupiedCount} có khách · ${data.tableCounts.billingCount} đang thanh toán`, Icon: Utensils, color: "bg-violet-50 text-violet-700", surface: "border-slate-200 bg-white" },
          ].map(({ title, value, detail, Icon, color, surface }) => (
            <div className={`flex items-start justify-between gap-3 rounded-xl border p-5 shadow-sm ${surface}`} key={title}>
              <div>
                <dt className="text-sm font-medium text-slate-600">{title}</dt>
                <dd className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value}</dd>
                <dd className="mt-1 text-xs text-slate-600">{detail}</dd>
              </div>
              <span aria-hidden="true" className={`rounded-lg p-2.5 ${color}`}><Icon className="h-5 w-5" /></span>
            </div>
          ))}
        </dl>
        {owner && <StatisticalAlerts key={data.today} today={data.today} shifts={data.shifts}
          enabled={!!config?.alerts} epoch={epoch} tenant={tenant} branch={branch} />}
        <DashboardCharts rows={owner ? data.rows : undefined} counts={data.tableCounts} />
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm">
          <span className="font-medium text-slate-800">{data.openShifts || data.reviewShifts ? `${data.openShifts} ca đang mở · ${data.reviewShifts} ca chờ duyệt lệch` : "Không có ca đang mở hoặc chờ duyệt"}</span>
          <span className="text-slate-600">Cập nhật mỗi 30 giây</span>
        </div>
        {config?.alerts && data.alerts && <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{data.alerts}</p>}
      </>}
    {owner && (config ? <form className="rounded-xl border border-slate-200 bg-white p-5" key={JSON.stringify(config)} onSubmit={e => {
      e.preventDefault();
      void save(new FormData(e.currentTarget));
    }}>
      <h2 className="text-lg font-semibold">Báo cáo cuối ngày</h2>
      <p>Thư thử nghiệm theo giờ Việt Nam. Lịch có hiệu lực đến khi dịch vụ khởi động lại.</p>
      <p>Cảnh báo theo lịch sử và hủy món qua trình duyệt khi trang này mở. Cảnh báo lệch két và báo cáo qua hộp thư thử nghiệm.</p>
      <fieldset className="cp4-actions" disabled={saving}>
        <label><input name="daily" type="checkbox" defaultChecked={config.daily} /> Nhận báo cáo</label>
        <label>Giờ gửi<input name="time" type="time" required defaultValue={config.time} /></label>
        <label><input name="alerts" type="checkbox" defaultChecked={config.alerts} /> Nhận cảnh báo</label>
        <button>Lưu lịch</button>
      </fieldset>
      <MessageBox>{message}</MessageBox>
    </form> : settings.isPaused ?
      <p role="alert">Đang ngoại tuyến. Lịch gửi báo cáo cuối ngày sẽ tải khi có mạng trở lại.</p> :
      settings.error instanceof ApiError && settings.error.status === 403 ?
        <p role="status">Tài khoản này chưa được phép cài đặt lịch gửi báo cáo cuối ngày tại chi nhánh này.</p> :
        settings.isError ? <div role="alert" className="cp4-error">
          Không tải được lịch gửi báo cáo cuối ngày. Kiểm tra kết nối và thử lại.{" "}
          <button type="button" disabled={settings.isFetching} onClick={() => void settings.refetch()}>Thử lại tải lịch</button>
        </div> : <p role="status">Đang tải lịch gửi báo cáo cuối ngày…</p>)}
  </section>;
}
