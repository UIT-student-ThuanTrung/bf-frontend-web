import { DashboardCancellations } from "./DashboardCancellations";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BranchShift } from "@/features/pos/api/shift";
import { getSessionEpoch } from "@/shared/auth/session";
import { useStaffNames } from "@/shared/auth/useStaffNames";
import { describe } from "./salesLabels";
import { formatVnd } from "@/shared/lib/format";
import { sales, type Row } from "./sales";
import { assess, cancellationStats, comparisonDays, peakStatement } from "./anomalies";

const number = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
const clock = (iso: string) => new Date(iso).toLocaleTimeString("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
});
const action = "cursor-pointer font-semibold text-blue-800 py-2";

function Reasons({ rows }: { rows: Row[] }) {
  const { names: people, loading } = useStaffNames();
  const directory = { people, shifts: new Map(), groups: new Map(), products: new Map() };
  return loading ? <p>Đang tải tên nhân viên…</p> : <ul>
    {rows.map((row, i) => <li key={i} className="flex justify-between gap-3 border-t py-2">
      <span className="break-words">{describe(row, directory)}</span>
      <strong className="shrink-0">{row.units} lượt</strong>
    </li>)}
  </ul>;
}

function Metric({ title, result, money, hint, children, detail }: {
  title: string; result: ReturnType<typeof assess>; money?: boolean; hint: string;
  children: React.ReactNode; detail?: React.ReactNode;
}) {
  const { current, center, limit, high } = result;
  const display = money ? formatVnd : number;
  const ratio = high && current !== undefined && center ? current / center : undefined;
  return <article className={"min-w-0 space-y-3 rounded-xl border p-4 text-slate-900 " +
    (high ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-slate-50")}>
    <h3 className="font-semibold">{title}</h3>
    {children}
    <p className={high ? "text-amber-900" : "text-slate-700"} role={high ? "alert" : undefined}>
      <strong>{result.message}{high && "."}</strong> {high && hint}
    </p>
    {current !== undefined && center !== undefined && <div className="space-y-2">
      {ratio !== undefined && ratio >= 1.05 && <p>Gấp <strong>{ratio.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} lần</strong> mức thường gặp.</p>}
      <p>{money ? "Mức lệch lớn nhất, tính cả thừa và thiếu" : "Lượt hủy trên 100 món đã bán"}</p>
      <div className="grid grid-cols-[auto_minmax(1rem,1fr)_auto] items-center gap-2 tabular-nums">
      {([["Hôm qua", current], ["Thường gặp", center]] as const).map(([label, value]) =>
        <div key={label} className="contents">
          <span>{label}</span>
          <div aria-hidden className="h-2 rounded bg-slate-200">
            <div className={"h-full rounded " + (label === "Thường gặp" ? "bg-slate-500" : high ? "bg-amber-600" : "bg-blue-600")}
              style={{ width: 100 * value / (Math.max(current, center) || 1) + "%" }} />
          </div>
          <strong className="text-right">{display(value)}</strong>
        </div>)}
      </div>
    </div>}
    {detail}
    <details className="text-slate-600">
      <summary className="cursor-pointer">Cơ sở so sánh · {result.count}/8 ngày</summary>
      {center !== undefined && <p>Trung vị {display(center)}{limit !== undefined && <> · Ngưỡng {display(limit)}</>}</p>}
    </details>
  </article>;
}

function Till({ statement }: { statement: NonNullable<BranchShift["statement"]> }) {
  const delta = Number(statement.variance);
  return <>
    <p className="text-xl font-bold">{delta === 0 ? "Két khớp sổ" : (delta < 0 ? "Thiếu " : "Thừa ") + formatVnd(Math.abs(delta))}</p>
    <p>{statement.label} · Kiểm đếm lúc {clock(statement.countedAt)}</p>
  </>;
}

export function StatisticalAlerts({ today, shifts, enabled, epoch, tenant, branch }: {
  today: string; shifts: BranchShift[]; enabled: boolean; epoch: number; tenant: string; branch: string;
}) {
  const [requested, setRequested] = useState(false);
  const visible = requested || enabled;
  const days = comparisonDays(today);
  const rates = useQuery({
    queryKey: ["cancellation-history", epoch, tenant, branch, today],
    enabled: visible, retry: false, staleTime: Infinity, gcTime: 0,
    queryFn: async ({ signal }) => {
      const values = [];
      let reasons: Row[] = [];
      // Reports aggregate cancellations by operator and reason, not by date.
      for (const date of days) {
        signal.throwIfAborted();
        if (epoch !== getSessionEpoch()) throw new Error("Phiên đã thay đổi.");
        const rows = await sales({ from: date, to: date }, signal);
        if (date === days[0]) reasons = rows.filter(row => row.dimension === "CANCEL" && row.units > 0);
        values.push(cancellationStats(rows));
      }
      return { ...assess(values.map(v => v.rate)), ...values[0], reasons };
    },
  });
  const statements = days.map(day => peakStatement(day, shifts));
  const peak = statements[0];
  const cash = assess(statements.map(s => s ? Math.abs(Number(s.variance)) : undefined));
  const [journal, setJournal] = useState(false);
  const [showReasons, setShowReasons] = useState(false);
  const weekday = new Date(days[0]).toLocaleDateString("vi-VN", { weekday: "long", timeZone: "UTC" });
  const sent = useRef(new Set<string>());
  const highCancellation = rates.isSuccess && rates.data.high;
  useEffect(() => {
    if (!enabled || epoch !== getSessionEpoch() || !("Notification" in window) || Notification.permission !== "granted") return;
    const alerts = [cash.high && "Lệch két", highCancellation && "Hủy món"];
    for (const label of alerts) {
      if (!label || sent.current.has(label)) continue;
      try {
        new Notification("Cần kiểm tra số liệu hôm qua", { body: label + " cao bất thường tại chi nhánh đang xem." });
        sent.current.add(label);
      } catch { /* The dashboard retains the warning. */ }
    }
  }, [enabled, epoch, cash.high, highCancellation]);

  return <section aria-label="Cảnh báo theo lịch sử" className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-sm">
    <h2 className="text-lg font-semibold">Cảnh báo theo lịch sử</h2>
    <p>So sánh hôm qua ({days[0].split("-").reverse().join("/")}) với 8 {weekday} trước đó tại chi nhánh này.</p>
    {!visible ? <button type="button" className="font-semibold text-blue-700" onClick={() => setRequested(true)}>Kiểm tra bất thường</button> : <>
      {rates.isSuccess && (cash.high || highCancellation) &&
        <p className="font-semibold text-amber-900">Có {Number(cash.high) + Number(highCancellation)} dấu hiệu cần kiểm tra</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {rates.isError ? <p role="alert">Chưa tải được lịch sử hủy món. <button type="button" className="font-semibold text-blue-700" onClick={() => void rates.refetch()}>Thử lại hủy món</button></p>
          : rates.isPaused ? <p>Đang ngoại tuyến.</p>
          : rates.data ? <Metric title="Hủy món đã gửi bếp" result={rates.data} hint="Xem lại lý do hủy trước khi kết luận."
              detail={<>{rates.data.reasons.length > 0 && <details onToggle={event => setShowReasons(event.currentTarget.open)}>
                <summary className={action}>Xem lượt hủy theo nhân viên và lý do</summary>
                {showReasons && <Reasons rows={rates.data.reasons} />}
              </details>}
              <button type="button" aria-expanded={journal} className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white"
                onClick={() => setJournal(!journal)}>{journal ? "Đóng nhật ký hủy món" : "Xem từng món bị hủy"}</button>
              {journal && <DashboardCancellations key={days[0]} day={days[0]} branch={branch} />}
              </>}>
              <p className="text-xl font-bold">{number(rates.data.events)} lượt hủy · {number(rates.data.sold)} món đã bán</p>
              <p>Một lượt có thể hủy nhiều món. Khi bán ít, mỗi lượt hủy làm tỷ lệ thay đổi nhiều.</p>
            </Metric>
          : <p role="status">Đang đối chiếu lịch sử hủy món…</p>}
        <Metric title="Ca có mức lệch két lớn nhất" result={cash} money hint="Đối chiếu biên bản kiểm đếm và thu chi của ca."
          detail={peak && <details>
            <summary className={action}>Xem chi tiết ca</summary>
            <p>Mở ca lúc {new Date(peak.openedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>
            <p>Theo sổ · {formatVnd(Number(peak.expected))}</p>
            <p>Thực đếm · {formatVnd(Number(peak.counted))}</p>
          </details>}>
          {peak && <Till statement={peak} />}
        </Metric>
      </div>
      <details className="text-slate-600">
        <summary className="cursor-pointer">Cách tính cảnh báo</summary>
        <p>Ngưỡng bằng trung vị cộng 3 lần trung vị của các độ lệch tuyệt đối so với trung vị. Chỉ cảnh báo khi vượt ngưỡng. Đây là dấu hiệu cần kiểm tra, chưa đủ để kết luận thất thoát.</p>
        <p>Tính theo giờ Việt Nam. Mỗi lượt hủy có thể gồm nhiều món. Bỏ ngày không có món bán khi tính lượt hủy. Lệch két tính theo ngày kiểm đếm, lấy mức lớn nhất kể cả thừa và thiếu.</p>
      </details>
    </>}
  </section>;
}
