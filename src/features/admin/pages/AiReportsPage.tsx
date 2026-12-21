import { SalesAssistant } from "./SalesAssistant";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { getSessionEpoch } from "@/shared/auth/session";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { caption, sales, sum } from "./sales";

export function AiReportsPage() {
  const claims = useSession()?.claims;
  const [days, setDays] = useState(7);
  const now = Date.now() + 7 * 3600000;
  const day = (offset: number) => new Date(now - offset * 86400000).toISOString().slice(0, 10);
  const from = day(days - 1);
  const to = day(0);
  const authorized = claims?.role === "OWNER" && !!claims.branchId;
  const query = useQuery({
    queryKey: ["sales-insights", getSessionEpoch(), claims?.tenantId, claims?.branchId, from, to],
    enabled: authorized, retry: false, gcTime: 0,
    queryFn: ({ signal }) => sales({ from, to }, signal),
  });
  const rows = query.data ?? [];
  const top = rows.filter(r => r.dimension === "ITEM").sort((a,b) => b.units - a.units).slice(0, 5);
  const scope = [getSessionEpoch(), claims?.tenantId, claims?.branchId, claims?.subject].join(":");
  return <section className="space-y-5">
    <h1 className="text-2xl font-bold">Phân tích bán hàng</h1>
    {authorized && <SalesAssistant key={scope} scope={scope} />}
    <h2 className="text-lg font-semibold">Báo cáo bán hàng</h2>
    <p>Báo cáo hoạt động độc lập với trợ lý. Dự báo thất thoát chưa khả dụng.</p>
    {!authorized ? <p>Chủ cửa hàng cần chọn chi nhánh để xem số liệu bán hàng.</p> : <>
      <div className="flex flex-wrap items-center gap-3">
        {[7,30].map(n => <button key={n} aria-pressed={n === days} onClick={() => setDays(n)}
          className="rounded-lg border bg-white px-4 py-2 aria-pressed:bg-blue-700 aria-pressed:text-white">{n} ngày</button>)}
        <span>{from.split("-").reverse().join("/")} – {to.split("-").reverse().join("/")}</span>
      </div>
      {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
        query.isPending ? <p role="status">Đang tải báo cáo…</p> :
        !rows.length ? <p>Chưa có giao dịch trong kỳ.</p> : <div className="space-y-4 rounded-xl border bg-white p-5">
          <p>Doanh thu sau hoàn · <strong>{formatVnd(sum(rows,"DAY") - sum(rows,"REFUND"))}</strong></p>
          <p>Đã thu tiền mặt · <strong>{formatVnd(rows.reduce((n,r) => r.dimension === "METHOD" && r.label === "CASH" ? n+r.amount : n,0))}</strong></p>
          <h2 className="font-semibold">Món bán chạy theo số lượng</h2>
          {top.map((row, index) => <div key={index}>
            <p>{caption(row)} · {row.units.toLocaleString("vi-VN")}</p>
            <div className="mt-1 h-2 rounded-full bg-blue-600" style={{width: row.units / (top[0]?.units ?? 1) * 100 + "%"}} />
          </div>)}
          {!top.length && <p>Chưa có dữ liệu theo món.</p>}
        </div>}
    </>}
  </section>;
}
