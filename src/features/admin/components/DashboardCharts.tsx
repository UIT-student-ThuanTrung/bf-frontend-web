import type { ReactNode } from "react";
import type { TableOverviewResponse } from "@/features/tables/api/table-api";
import { formatVnd } from "@/shared/lib/format";
import { caption, type Row } from "../pages/sales";

type TableCounts = Pick<TableOverviewResponse, "availableCount" | "occupiedCount" | "billingCount" | "reservedCount">;

const axisNumber = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const markedHours = new Set([0, 6, 12, 18, 23]);

function ChartCard({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {detail && <p className="mt-1 text-sm text-slate-600">{detail}</p>}
      {children}
    </section>
  );
}

function HourlySales({ rows }: { rows: Row[] }) {
  const hours = Array<number>(24).fill(0);
  for (const row of rows) {
    if (row.dimension === "HOUR" && /^(?:[01]\d|2[0-3])$/.test(row.label)) {
      hours[Number(row.label)] += row.amount;
    }
  }
  const peak = Math.max(...hours);
  const magnitude = peak ? 10 ** Math.floor(Math.log10(peak)) : 1;
  const scale = Math.ceil(peak / magnitude) * magnitude;
  const unit = scale >= 1_000_000 ? { amount: 1_000_000, label: "triệu đồng" }
    : scale >= 1_000 ? { amount: 1_000, label: "nghìn đồng" }
    : { amount: 1, label: "đồng" };

  return (
    <ChartCard title="Tiền thu theo giờ" detail="Theo giờ Việt Nam · Chưa trừ tiền hoàn">
      {peak === 0 ? (
        <p className="mt-5 flex min-h-40 items-center justify-center rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-600">
          Chưa có khoản thanh toán nào hôm nay.
        </p>
      ) : (
        <div className="mt-4">
          <p className="mb-2 text-xs text-slate-600">Đơn vị: {unit.label}</p>
          <div className="flex gap-2 sm:gap-3">
          <div aria-hidden="true" className="flex h-56 shrink-0 flex-col justify-between pb-px text-right text-xs text-slate-600 tabular-nums">
            {[scale, scale * 0.75, scale * 0.5, scale * 0.25, 0].map((tick) => <span key={tick}>{axisNumber.format(tick / unit.amount)}</span>)}
          </div>
          <div className="min-w-0 flex-1">
            <ol aria-label="Số tiền theo từng giờ" className="relative flex h-56 items-end gap-px border-b border-slate-200 bg-[linear-gradient(to_top,#e2e8f0_1px,transparent_1px)] bg-[length:100%_25%] sm:gap-1">
              {hours.map((amount, hour) => {
                const label = `${String(hour).padStart(2, "0")}:00 · ${formatVnd(amount)}`;
                return (
                  <li key={hour} className="group relative flex h-full min-w-0 flex-1 items-end justify-center" tabIndex={amount > 0 ? 0 : undefined}>
                    <span className="sr-only">{label}</span>
                    {amount > 0 && <>
                      <div aria-hidden="true" style={{ height: `${100 * amount / scale}%` }} className="min-h-1 w-full max-w-7 rounded-t-sm bg-blue-600 group-hover:bg-blue-800 group-focus:bg-blue-800" />
                      <span aria-hidden="true" className={`pointer-events-none absolute top-1 z-10 hidden whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-xs text-white group-hover:block group-focus:block ${hour < 4 ? "left-0" : hour > 19 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>{label}</span>
                    </>}
                  </li>
                );
              })}
            </ol>
            <div aria-hidden="true" className="mt-2 flex justify-between text-[10px] text-slate-600 sm:text-xs">
              {Array.from(markedHours, (hour) => <span key={hour}>{String(hour).padStart(2, "0")}:00</span>)}
            </div>
          </div>
          </div>
        </div>
      )}
    </ChartCard>
  );
}

function PaymentMix({ rows }: { rows: Row[] }) {
  const methods = rows.filter((row) => row.dimension === "METHOD").sort((a, b) => b.amount - a.amount);
  const total = methods.reduce((sum, row) => sum + row.amount, 0);

  return (
    <ChartCard title="Phương thức thanh toán" detail="Tỷ trọng trên tổng tiền thu">
      {total === 0 ? <p className="mt-4 text-sm text-slate-600">Chưa có giao dịch để phân loại.</p> : (
        <ul className="mt-4 space-y-3">
          {methods.map((row) => {
            const share = 100 * row.amount / total;
            return (
              <li key={row.label}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                  <span className="font-medium text-slate-800">{caption(row)}</span>
                  <span className="text-slate-600 tabular-nums">{formatVnd(row.amount)} · {share.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span>
                </div>
                <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: `${share}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </ChartCard>
  );
}

function TableStatusChart({ counts }: { counts: TableCounts }) {
  const statuses = [
    { label: "Trống", count: counts.availableCount, color: "bg-slate-300" },
    { label: "Có khách", count: counts.occupiedCount, color: "bg-blue-600" },
    { label: "Đang thanh toán", count: counts.billingCount, color: "bg-orange-500" },
    { label: "Đã đặt", count: counts.reservedCount, color: "bg-violet-600" },
  ];
  const total = statuses.reduce((sum, status) => sum + status.count, 0);

  return (
    <ChartCard title="Trạng thái bàn">
      {total === 0 ? <p className="mt-4 text-sm text-slate-600">Chi nhánh chưa có bàn trên sơ đồ.</p> : (
        <>
          <div aria-hidden="true" className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
            {statuses.filter(({ count }) => count > 0).map(({ label, count, color }) => (
              <span key={label} className={color} style={{ width: `${100 * count / total}%` }} />
            ))}
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm text-slate-700">
            {statuses.map(({ label, count, color }) => (
              <div key={label} className="flex items-center justify-between gap-1.5">
                <dt className="flex items-center gap-1.5"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${color}`} />{label}</dt>
                <dd className="font-semibold text-slate-900 tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </ChartCard>
  );
}

export function DashboardCharts({ rows, counts }: { rows?: Row[]; counts: TableCounts }) {
  if (!rows) return <TableStatusChart counts={counts} />;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <HourlySales rows={rows} />
      <div className="grid min-w-0 content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
        <PaymentMix rows={rows} />
        <TableStatusChart counts={counts} />
      </div>
    </div>
  );
}
