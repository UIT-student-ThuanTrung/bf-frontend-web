import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BranchShift } from "@/features/pos/api/shift";
import { getSessionEpoch } from "@/shared/auth/session";
import { sales } from "./sales";
import { assess, cancellations, comparisonDays, peakVariance } from "./anomalies";

function Metric({ title, result, unit, hint }: {
  title: string; result: ReturnType<typeof assess>; unit: string; hint: string;
}) {
  const display = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 3 }) + unit;
  return <div className={result.high ? "rounded-lg bg-amber-50 p-4 text-amber-900" : "rounded-lg bg-slate-50 p-4"}>
    <h3 className="font-semibold">{title}</h3>
    <p className="my-1 tabular-nums">
      {result.current !== undefined && <>Hôm qua {display(result.current)} · </>}
      {result.count}/8 ngày đối chiếu
    </p>
    {result.center !== undefined && <p>Trung vị {display(result.center)}
      {result.limit !== undefined && <> · Ngưỡng {display(result.limit)}</>}
    </p>}
    <p role={result.high ? "alert" : undefined}>{result.message} {result.high && hint}</p>
  </div>;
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
      // Reports aggregate cancellations by operator and reason, not by date.
      for (const date of days) {
        signal.throwIfAborted();
        if (epoch !== getSessionEpoch()) throw new Error("Phiên đã thay đổi.");
        values.push(cancellations(await sales({ from: date, to: date }, signal)));
      }
      return assess(values);
    },
  });
  const cash = assess(days.map(day => peakVariance(day, shifts)));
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
    <p>So sánh hôm qua ({days[0].split("-").reverse().join("/")}) với 8 ngày cùng thứ trước đó tại chi nhánh này.</p>
    {!visible ? <button type="button" className="font-semibold text-blue-700" onClick={() => setRequested(true)}>Kiểm tra bất thường</button> : <>
      <div className="grid gap-3 md:grid-cols-2">
        {rates.isError ? <p role="alert">Chưa tải được lịch sử hủy món. <button type="button" className="font-semibold text-blue-700" onClick={() => void rates.refetch()}>Thử lại hủy món</button></p>
          : rates.isPaused ? <p>Đang ngoại tuyến.</p>
          : rates.data ? <Metric title="Lượt hủy gửi bếp trên 100 món đã bán" result={rates.data} unit="" hint="Xem lại lý do hủy trong báo cáo bán hàng." />
          : <p role="status">Đang đối chiếu lịch sử hủy món…</p>}
        <Metric title="Chênh lệch két lớn nhất trong các ca đã chốt" result={cash} unit=" đ" hint="Đối chiếu biên bản kiểm đếm và thu chi của ca." />
      </div>
      <details className="text-slate-600">
        <summary className="cursor-pointer">Cách tính cảnh báo</summary>
        <p>Ngưỡng bằng trung vị cộng 3 lần trung vị của các độ lệch tuyệt đối so với trung vị. Chỉ cảnh báo khi vượt ngưỡng. Đây là dấu hiệu cần kiểm tra, chưa đủ để kết luận thất thoát.</p>
        <p>Tính theo giờ Việt Nam. Mỗi lượt hủy có thể gồm nhiều món. Bỏ ngày không có món bán khi tính lượt hủy. Lệch két tính theo ngày kiểm đếm, lấy mức lớn nhất kể cả thừa và thiếu.</p>
      </details>
    </>}
  </section>;
}
