import { useState } from "react";
import { Navigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/shared/auth/useSession";
import { getSessionEpoch } from "@/shared/auth/session";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { caption, names, previous, sales, sum, workbook, type Period, type Row } from "./sales";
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
  const prior = previous(period);
  const query = useQuery({
    queryKey: ["owner-sales", getSessionEpoch(), branch, period], retry: false, gcTime: 0,
    queryFn: ({ signal }) => Promise.all([sales(period, signal), sales(prior, signal)]),
  });
  return <section className="cp4-screen space-y-4">
    <h1 className="text-2xl font-bold">Báo cáo doanh thu</h1>
    <form onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const from = String(form.get("from")), to = String(form.get("to"));
      if (from === period.from && to === period.to) void query.refetch();
      else setPeriod({ from, to });
    }}>
      <fieldset className="cp4-actions" disabled={query.isFetching}>
        <label>Từ ngày<input type="date" name="from" required min="2000-01-01" max={today} defaultValue={today} /></label>
        <label>Đến ngày<input type="date" name="to" required min="2000-01-01" max={today} defaultValue={today} /></label>
        <button>Xem báo cáo</button>
      </fieldset>
    </form>
    <p>Chọn tối đa 366 ngày theo giờ Việt Nam. Đơn được tính vào ngày tất toán.</p>
    {query.isError ? <ReadError error={query.error} retry={() => void query.refetch()} /> :
      query.isPaused ? <p role="alert">Đang ngoại tuyến. Báo cáo bán hàng sẽ tải khi có mạng trở lại.</p> : !query.data ? <p role="status">Đang tải…</p> :
        <Results rows={query.data[0]} before={query.data[1]} period={period} branch={branch} />}
  </section>;
}

function Results({ rows, before, period, branch }: { rows: Row[]; before: Row[]; period: Period; branch: string }) {
  const gross = sum(rows, "DAY"), refunds = sum(rows, "REFUND"), prior = previous(period);
  const change = gross - sum(before, "DAY");
  if (!rows.length) return <p role="status">Kỳ này chưa có dữ liệu.</p>;
  const mismatch = ["SHIFT", "METHOD", "STAFF", "TYPE"].some(key => sum(rows, key as Row["dimension"]) !== gross)
    || sum(rows, "ITEM") + sum(rows, "FEE") !== gross;
  const header = "Doanh thu · " + period.from + " – " + period.to;
  const compare = "Chênh lệch tiền thu so với " + prior.from + " – " + prior.to;
  function download() {
    const xml = workbook([[header, branch], ["Đã thu", gross], ["Đã hoàn", refunds], ["Còn lại", gross - refunds],
      [compare, change], ["Chiều", "Nội dung", "Số lượng", "VND"],
      ...rows.map(r => [names[r.dimension], caption(r), r.units, r.amount])]);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([xml], { type: "application/vnd.ms-excel" }));
    link.download = "doanh-thu-" + period.from + "-" + period.to + ".xml";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <>
    {mismatch && <p role="alert">Số liệu chưa khớp. Kiểm tra biên bản chốt ca trước khi xuất.</p>}
    <div className="cp4-actions">
      <button disabled={mismatch} onClick={download}>Xuất Excel</button>
      <button disabled={mismatch} onClick={() => window.print()}>In / Lưu PDF</button>
    </div>
    <article className="print-shift space-y-4">
      <h2 className="text-xl font-semibold">{header}</h2>
      <p>Chi nhánh {branch}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Đã thu", gross], ["Đã hoàn", refunds], ["Còn lại", gross - refunds]].map(([title, value]) =>
          <div key={title} className="rounded-lg border p-4">{title}<strong className="block text-xl">{formatVnd(Number(value))}</strong></div>)}
      </div>
      <p>{compare} · {formatVnd(change)}</p>
      <p>Món và nhóm xếp từ bán nhiều đến bán ít, chưa bao gồm phí. Giờ đông nhất đứng đầu. Phương thức và người thu đếm lượt thanh toán.</p>
      {Object.entries(names).map(([key, name]) => {
        const group = rows.filter(r => r.dimension === key);
        return group.length > 0 && <section key={key}>
          <h3 className="font-semibold">{name}</h3>
          <table className="w-full text-sm">
            <thead><tr><th className="text-left">Nội dung</th><th>Số lượng</th><th className="text-right">VND</th></tr></thead>
            <tbody>{group.map((r, i) => <tr key={i} className="border-t">
              <td className="break-all py-2">{caption(r)}</td><td className="text-center">{r.units}</td>
              <td className="text-right tabular-nums">{key === "CANCEL" ? "—" : formatVnd(r.amount)}</td>
            </tr>)}</tbody>
          </table>
        </section>;
      })}
    </article>
  </>;
}
