import { useState } from "react";
import { Navigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { getSessionEpoch } from "@/shared/auth/session";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { useActiveBranch } from "@/shared/auth/branch-context";
import { Breakdown, ReportPicker, Trend } from "./SalesCharts";
import { dateLabel, useSalesLabels, type Dimension, type View } from "./salesLabels";
import { names, previous, sales, sum, workbook, type Period, type Row } from "./sales";
import "@/features/pos/pages/shift.css";

export default function SalesPage() {
  const claims = useSession()?.claims;
  if (claims?.role !== "OWNER") return <Navigate to="/admin/dashboard" replace />;
  if (!claims.branchId) return <p>Chọn chi nhánh để xem doanh thu.</p>;
  return <Report key={getSessionEpoch()} branch={claims.branchId} />;
}

function Report({ branch }: { branch: string }) {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const [period, setPeriod] = useState<Period>({ from: today, to: today });
  const [invalid, setInvalid] = useState(false);
  const prior = previous(period);
  const query = useQuery({
    queryKey: ["owner-sales", getSessionEpoch(), branch, period], retry: false, gcTime: 0,
    queryFn: ({ signal }) => Promise.all([sales(period, signal), sales(prior, signal)]),
  });
  return <section className="space-y-4 text-slate-900">
    <h1 className="text-2xl font-bold">Báo cáo doanh thu</h1>
    <form onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const from = String(form.get("from")), to = String(form.get("to"));
      if (from > to || Date.parse(to) - Date.parse(from) > 365 * 86400000) { setInvalid(true); return; }
      setInvalid(false);
      if (from === period.from && to === period.to) void query.refetch();
      else setPeriod({ from, to });
    }}>
      <fieldset className="flex min-w-0 flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4" disabled={query.isFetching}>
        <label className="grid min-w-0 flex-1 basis-36 gap-1 text-sm">Từ ngày<input className="min-w-0 rounded-lg border border-slate-300 p-2" type="date" name="from" required min="2000-01-01" max={today} defaultValue={today} /></label>
        <label className="grid min-w-0 flex-1 basis-36 gap-1 text-sm">Đến ngày<input className="min-w-0 rounded-lg border border-slate-300 p-2" type="date" name="to" required min="2000-01-01" max={today} defaultValue={today} /></label>
        <button className="w-full rounded-lg bg-blue-700 px-5 sm:w-auto py-2 text-sm font-medium text-white">Xem báo cáo</button>
      </fieldset>
    </form>
    {invalid && <p role="alert">Chọn ngày kết thúc từ ngày bắt đầu, tối đa 366 ngày.</p>}
    <p className="text-sm text-slate-600">Chọn tối đa 366 ngày theo giờ Việt Nam. Đơn được tính theo ngày hoàn tất thanh toán.</p>
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      query.isPaused ? <p role="alert">Đang ngoại tuyến. Báo cáo bán hàng sẽ tải khi có mạng trở lại.</p> : !query.data ? <p role="status">Đang tải…</p> :
        <Results rows={query.data[0]} before={query.data[1]} period={period} branch={branch} />}
  </section>;
}

function Results({ rows, before, period, branch: id }: { rows: Row[]; before: Row[]; period: Period; branch: string }) {
  const [view, setView] = useState<View>("overview");
  const { branch: active } = useActiveBranch();
  const branch = active?.branchId === id ? active.branchName : "Chi nhánh đang chọn";
  const { label, pending } = useSalesLabels(id, rows);
  const gross = sum(rows, "DAY"), refunds = sum(rows, "REFUND"), prior = previous(period);
  const change = gross - sum(before, "DAY");
  if (!rows.length) return <p role="status">Kỳ này chưa có dữ liệu.</p>;
  const mismatch = ["SHIFT", "METHOD", "STAFF", "TYPE"].some(key => sum(rows, key as Row["dimension"]) !== gross)
    || sum(rows, "ITEM") + sum(rows, "FEE") !== gross;
  const header = "Doanh thu · " + dateLabel(period.from) + " – " + dateLabel(period.to);
  const compare = "Chênh lệch tiền thu so với " + dateLabel(prior.from) + " – " + dateLabel(prior.to);
  function download() {
    const xml = workbook([[header, branch], ["Đã thu", gross], ["Đã hoàn", refunds], ["Còn lại", gross - refunds],
      [compare, change], ["Nhóm", "Nội dung", "Số lượng", "VND"],
      ...rows.map(r => [names[r.dimension], label(r), r.units, r.amount])]);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([xml], { type: "application/vnd.ms-excel" }));
    link.download = "doanh-thu-" + period.from + "-" + period.to + ".xml";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const groups = (Object.keys(names) as Dimension[]).map(key => {
    const items = rows.filter(r => r.dimension === key);
    if (key === "DAY" || key === "HOUR") items.sort((a,b) => a.label.localeCompare(b.label));
    if (key === "SHIFT") items.sort((a,b) => b.amount - a.amount);
    return { key, items };
  });
  return <>
    {mismatch && <p role="alert" className="text-rose-700">Số liệu chưa khớp. Kiểm tra biên bản chốt ca trước khi xuất.</p>}
    <article className="print-shift space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold">{header}</h2><p className="text-sm text-slate-600">{branch}</p></div>
        <div className="flex gap-2 print:hidden">
          <button className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50" disabled={mismatch || pending} onClick={download}>Xuất Excel</button>
          <button className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50" disabled={mismatch || pending} onClick={() => window.print()}>In / Lưu PDF</button>
        </div>
      </div>
      <div className="grid gap-1 sm:grid-cols-3 sm:gap-3">
        {[["Đã thu", gross], ["Đã hoàn", refunds], ["Còn lại", gross - refunds]].map(([title, value]) =>
          <div key={title} className="flex flex-wrap items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm sm:block sm:px-4 sm:py-3">{title}<strong className="block text-base tabular-nums sm:text-xl">{formatVnd(Number(value))}</strong></div>)}
      </div>
      <p className="text-sm text-slate-600">{compare} · {formatVnd(change)}</p>
      <div className="space-y-4">
        <ReportPicker view={view} choose={setView} />
        {pending && <p role="status">Đang tải tên và thông tin ca…</p>}
        {(view === "overview" || view === "DAY" || view === "all") &&
          <div className="print:hidden"><Trend rows={rows} before={before} period={period} /></div>}
        {view === "overview" && <div className="grid gap-4 lg:grid-cols-2 print:hidden">
          {(["ITEM", "METHOD"] as const).map(key => {
            const items = rows.filter(r => r.dimension === key);
            return items.length > 0 && <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4" key={key}>
              <h3 className="font-semibold">{key === "ITEM" ? "Món bán chạy theo số lượng" : "Tỷ trọng tiền thu theo phương thức"}</h3>
              <Breakdown dimension={key} group={items} label={label} />
            </section>;
          })}
        </div>}
        {groups.map(({ key, items }) => {
          const selected = view === key || view === "all";
          if (!items.length) return view === key && <p className="print:hidden" key={key} role="status">Kỳ này chưa có dữ liệu cho nhóm {names[key]}.</p>;
          const volume = key === "CANCEL" ? "Lượt hủy" : key === "ITEM" || key === "CATEGORY" ? "Số món" :
            key === "STAFF" || key === "METHOD" ? "Lượt thanh toán" :
            key === "DISCOUNT" || key === "FEE" || key === "REFUND" ? "Số lượt" : "Số đơn";
          return <section key={key} className={(selected ? "" : "hidden print:block ") + "space-y-4 rounded-xl border border-slate-200 bg-white p-4 print:border-0 print:p-0"}>
            <h3 className="font-semibold">{names[key]}</h3>
            {selected && key !== "DAY" && <div className="print:hidden"><Breakdown dimension={key} group={items} label={label} /></div>}
            {(key === "ITEM" || key === "CATEGORY") && <p className="text-sm text-slate-600">Tiền món chưa gồm phí dịch vụ. Bảng xếp theo số lượng bán.</p>}
            <div className="max-h-[55vh] overflow-auto print:max-h-none print:overflow-visible">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-white"><tr className="text-slate-600">
                <th className="py-2 text-left">{key === "HOUR" ? "Khung giờ" : key === "CANCEL" || key === "DISCOUNT" ? "Nhân viên · Lý do" : key === "REFUND" || key === "FEE" ? "Ca bán" : names[key]}</th>
                <th className="px-1">{volume}</th>
                {key !== "CANCEL" && <th className="text-right">{key === "DISCOUNT" ? "Tiền giảm" : key === "REFUND" ? "Tiền hoàn" : "Tiền thu"}</th>}
              </tr></thead>
              <tbody>{items.map((r, i) => <tr key={i} className="border-t border-slate-200">
                <td className="py-2 [overflow-wrap:anywhere]">{key === "SHIFT" && "Ca " + (i+1) + " · "}{label(r)}</td>
                <td className="text-center">{r.units}</td>
                {key !== "CANCEL" && <td className="text-right tabular-nums">{formatVnd(r.amount)}</td>}
              </tr>)}</tbody>
            </table>
            </div>
          </section>;
        })}
      </div>
    </article>
  </>;
}
